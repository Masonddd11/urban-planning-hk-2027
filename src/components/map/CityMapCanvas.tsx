"use client";

import { useEffect, useRef, useState } from "react";
import type * as CesiumTypes from "cesium";
import {
  CESIUM_BASE_URL,
  CSDI_BUILDING_TILESET_URL,
  getDistrictPreset,
} from "@/lib/map-config";
import type {
  HoveredZone,
  MapStatus,
  MassingOverlay,
  RankedSitePin,
} from "@/lib/map-types";
import { ZONE_CATEGORIES, type ZoneCategoryKey } from "@/lib/zone-colors";

type Props = {
  activeDistrict: string;
  zoneFilters: ZoneCategoryKey[];
  opacity: number;
  showBuildings: boolean;
  selectedZoneId: number | null;
  massing?: MassingOverlay | null;
  drawMode?: boolean;
  customSiteRing?: Array<[number, number]> | null;
  scannerSites?: RankedSitePin[];
  onDrawComplete?: (ring: Array<[number, number]>) => void;
  onDrawCancel?: () => void;
  onSelectZone: (id: number | null) => void;
  onStatusChange?: (status: MapStatus) => void;
};

type CesiumModule = typeof CesiumTypes;

declare global {
  interface Window {
    CESIUM_BASE_URL?: string;
  }
}

type Position = [number, number];
type ZoneFeature = {
  properties: Record<string, unknown>;
  geometry: unknown;
};

function pointInRing(point: Position, ring: Position[]) {
  let inside = false;

  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const intersects =
      yi > point[1] !== yj > point[1] &&
      point[0] < ((xj - xi) * (point[1] - yi)) / (yj - yi) + xi;

    if (intersects) inside = !inside;
  }

  return inside;
}

function pointInPolygon(point: Position, polygon: Position[][]) {
  if (!polygon.length || !pointInRing(point, polygon[0])) return false;
  return !polygon.slice(1).some((hole) => pointInRing(point, hole));
}

function pointInGeometry(point: Position, geometry: unknown) {
  if (!geometry || typeof geometry !== "object") return false;

  const shape = geometry as { type?: string; coordinates?: unknown };

  if (shape.type === "Polygon") {
    return pointInPolygon(point, shape.coordinates as Position[][]);
  }

  if (shape.type === "MultiPolygon") {
    return (shape.coordinates as Position[][][]).some((polygon) =>
      pointInPolygon(point, polygon),
    );
  }

  return false;
}

function findZoneAt(point: Position, features: ZoneFeature[]) {
  return features.find((feature) => pointInGeometry(point, feature.geometry));
}

function outerRing(geometry: unknown): Position[] | null {
  if (!geometry || typeof geometry !== "object") return null;

  const shape = geometry as { type?: string; coordinates?: unknown };

  if (shape.type === "Polygon") {
    return (shape.coordinates as Position[][])[0] ?? null;
  }

  if (shape.type === "MultiPolygon") {
    return (shape.coordinates as Position[][][])[0]?.[0] ?? null;
  }

  return null;
}

function readProperty(
  entity: CesiumTypes.Entity,
  key: string,
): unknown {
  const property = entity.properties?.[key] as
    | { getValue?: (time?: CesiumTypes.JulianDate) => unknown }
    | undefined;

  return property?.getValue?.();
}

export default function CityMapCanvas({
  activeDistrict,
  zoneFilters,
  opacity,
  showBuildings,
  selectedZoneId,
  massing = null,
  drawMode = false,
  customSiteRing = null,
  scannerSites = [],
  onDrawComplete,
  onDrawCancel,
  onSelectZone,
  onStatusChange,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<CesiumTypes.Viewer | null>(null);
  const cesiumRef = useRef<CesiumModule | null>(null);
  const dataSourceRef = useRef<CesiumTypes.GeoJsonDataSource | null>(null);
  const tilesetRef = useRef<CesiumTypes.Cesium3DTileset | null>(null);
  const entitiesRef = useRef(new Map<number, CesiumTypes.Entity>());
  const zoneLookupRef = useRef<ZoneFeature[]>([]);
  const selectedEntityRef = useRef<CesiumTypes.Entity | null>(null);
  const selectedOutlineRef = useRef<CesiumTypes.Entity | null>(null);
  const bufferEntityRef = useRef<CesiumTypes.Entity | null>(null);
  const massingEntityRef = useRef<CesiumTypes.Entity | null>(null);
  const customSiteEntityRef = useRef<CesiumTypes.Entity | null>(null);
  const customSiteOutlineRef = useRef<CesiumTypes.Entity | null>(null);
  const scannerEntitiesRef = useRef<CesiumTypes.Entity[]>([]);
  const drawModeRef = useRef(drawMode);
  const onDrawCompleteRef = useRef(onDrawComplete);
  const onDrawCancelRef = useRef(onDrawCancel);
  const onSelectRef = useRef(onSelectZone);
  const onStatusRef = useRef(onStatusChange);
  const activeDistrictRef = useRef(activeDistrict);
  const showBuildingsRef = useRef(showBuildings);
  const [hovered, setHovered] = useState<HoveredZone | null>(null);
  const [dataVersion, setDataVersion] = useState(0);

  useEffect(() => {
    onSelectRef.current = onSelectZone;
  }, [onSelectZone]);

  useEffect(() => {
    onStatusRef.current = onStatusChange;
  }, [onStatusChange]);

  useEffect(() => {
    drawModeRef.current = drawMode;
  }, [drawMode]);

  useEffect(() => {
    onDrawCompleteRef.current = onDrawComplete;
  }, [onDrawComplete]);

  useEffect(() => {
    onDrawCancelRef.current = onDrawCancel;
  }, [onDrawCancel]);

  useEffect(() => {
    activeDistrictRef.current = activeDistrict;
  }, [activeDistrict]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const entityMap = entitiesRef.current;
    let cancelled = false;
    const controller = new AbortController();
    const status: MapStatus = { tiles: "loading", data: "loading" };
    const emitStatus = (patch: Partial<MapStatus>) => {
      Object.assign(status, patch);
      onStatusRef.current?.({ ...status });
    };

    emitStatus({});

    const wakeTimer = window.setTimeout(() => {
      if (!cancelled) emitStatus({ data: "waking" });
    }, 2000);

    (async () => {
      window.CESIUM_BASE_URL = CESIUM_BASE_URL;
      const Cesium = await import("cesium");
      if (cancelled) return;

      cesiumRef.current = Cesium;
      Cesium.Ion.defaultAccessToken = "";

      const viewer = new Cesium.Viewer(container, {
        animation: false,
        timeline: false,
        baseLayerPicker: false,
        geocoder: false,
        homeButton: false,
        sceneModePicker: false,
        navigationHelpButton: false,
        fullscreenButton: false,
        infoBox: false,
        selectionIndicator: false,
        baseLayer: false,
        terrainProvider: new Cesium.EllipsoidTerrainProvider(),
        requestRenderMode: false,
        scene3DOnly: true,
      });

      if (cancelled) {
        viewer.destroy();
        return;
      }

      viewerRef.current = viewer;
      viewer.scene.globe.baseColor = Cesium.Color.fromCssColorString("#07111f");
      viewer.scene.globe.showGroundAtmosphere = false;
      viewer.scene.backgroundColor = Cesium.Color.fromCssColorString("#020617");
      viewer.scene.fog.enabled = false;
      viewer.scene.screenSpaceCameraController.minimumZoomDistance = 300;
      viewer.scene.screenSpaceCameraController.maximumZoomDistance = 50000;

      const osm = new Cesium.UrlTemplateImageryProvider({
        url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
        credit: new Cesium.Credit("© OpenStreetMap contributors"),
        maximumLevel: 19,
      });
      const imagery = viewer.imageryLayers.addImageryProvider(osm);
      imagery.brightness = 0.45;
      imagery.saturation = 0.25;
      imagery.contrast = 1.15;

      const preset = getDistrictPreset(activeDistrictRef.current);
      viewer.camera.setView({
        destination: Cesium.Cartesian3.fromDegrees(
          preset.lng,
          preset.lat,
          preset.height,
        ),
        orientation: {
          heading: 0,
          pitch: Cesium.Math.toRadians(preset.pitch),
          roll: 0,
        },
      });

      const handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);

      handler.setInputAction(
        (movement: { position: CesiumTypes.Cartesian2 }) => {
          if (drawModeRef.current) return;

          const picked = viewer.scene.pick(movement.position);
          const pickedEntity = picked?.id as CesiumTypes.Entity | undefined;
          const scannerZoneId = pickedEntity
            ? Number(readProperty(pickedEntity, "scannerZoneId"))
            : Number.NaN;

          if (Number.isFinite(scannerZoneId) && scannerZoneId > 0) {
            onSelectRef.current(scannerZoneId);
            return;
          }

          const cartesian = viewer.camera.pickEllipsoid(
            movement.position,
            Cesium.Ellipsoid.WGS84,
          );

          if (!cartesian) {
            onSelectRef.current(null);
            return;
          }

          const carto = Cesium.Cartographic.fromCartesian(cartesian);
          const feature = findZoneAt(
            [
              Cesium.Math.toDegrees(carto.longitude),
              Cesium.Math.toDegrees(carto.latitude),
            ],
            zoneLookupRef.current,
          );

          if (!feature) {
            onSelectRef.current(null);
            return;
          }

          const zoneId = Number(feature.properties.id);
          if (Number.isFinite(zoneId)) onSelectRef.current(zoneId);
        },
        Cesium.ScreenSpaceEventType.LEFT_CLICK,
      );

      handler.setInputAction(
        (movement: { endPosition: CesiumTypes.Cartesian2 }) => {
          const cartesian = viewer.camera.pickEllipsoid(
            movement.endPosition,
            Cesium.Ellipsoid.WGS84,
          );

          if (!cartesian) {
            setHovered(null);
            return;
          }

          const carto = Cesium.Cartographic.fromCartesian(cartesian);
          const feature = findZoneAt(
            [
              Cesium.Math.toDegrees(carto.longitude),
              Cesium.Math.toDegrees(carto.latitude),
            ],
            zoneLookupRef.current,
          );

          if (!feature) {
            setHovered(null);
            return;
          }

          setHovered({
            zoneCode: String(feature.properties.zoneCode ?? ""),
            zoneCategory: String(feature.properties.zoneCategory ?? ""),
            x: movement.endPosition.x,
            y: movement.endPosition.y,
          });
        },
        Cesium.ScreenSpaceEventType.MOUSE_MOVE,
      );

      Cesium.Cesium3DTileset.fromUrl(CSDI_BUILDING_TILESET_URL, {
        maximumScreenSpaceError: 32,
        skipLevelOfDetail: true,
      })
        .then((tileset) => {
          if (cancelled) {
            tileset.destroy();
            return;
          }

          tilesetRef.current = tileset;
          tileset.show = showBuildingsRef.current;
          viewer.scene.primitives.add(tileset);
          emitStatus({ tiles: "ready" });
        })
        .catch((error: unknown) => {
          console.error("CSDI 3D tiles failed to load", error);
          emitStatus({
            tiles: "unavailable",
            message: "3D building mesh unavailable — showing 2.5D zoning.",
          });
        });

      try {
        let collection: unknown;

        try {
          const response = await fetch(
            "/api/v1/zones?bbox=113.9,22.4,114.25,22.6",
            { signal: controller.signal },
          );

          if (!response.ok) {
            throw new Error(`Zones API returned ${response.status}`);
          }

          collection = await response.json();
          emitStatus({ data: "api" });
        } catch (error) {
          if (controller.signal.aborted) return;

          console.warn("Zones API unavailable; using static fallback", error);
          const fallback = await fetch(
            "/data/northern_metropolis_fallback.geojson",
            { signal: controller.signal },
          );

          if (!fallback.ok) {
            throw new Error(`Fallback GeoJSON returned ${fallback.status}`);
          }

          collection = await fallback.json();
          emitStatus({
            data: "fallback",
            message: "Using bundled OZP fallback data.",
          });
        }

        if (cancelled) return;

        zoneLookupRef.current =
          (collection as { features?: ZoneFeature[] }).features ?? [];

        const dataSource = await Cesium.GeoJsonDataSource.load(collection, {
          clampToGround: true,
          fill: Cesium.Color.fromCssColorString("#F4A261").withAlpha(0.55),
        });

        if (cancelled) {
          return;
        }

        dataSourceRef.current = dataSource;
        viewer.dataSources.add(dataSource);

        for (const entity of dataSource.entities.values) {
          const zoneId = Number(readProperty(entity, "id"));
          const category = String(
            readProperty(entity, "zoneCategory") ?? "undetermined",
          ) as ZoneCategoryKey;

          if (!Number.isFinite(zoneId) || !entity.polygon) continue;

          const meta =
            ZONE_CATEGORIES.find((item) => item.key === category) ??
            ZONE_CATEGORIES[ZONE_CATEGORIES.length - 1];

          entity.polygon.classificationType = new Cesium.ConstantProperty(
            Cesium.ClassificationType.BOTH,
          );
          entity.polygon.outline = new Cesium.ConstantProperty(false);
          entity.polygon.material = new Cesium.ColorMaterialProperty(
            Cesium.Color.fromCssColorString(meta.color).withAlpha(
              opacity / 100,
            ),
          );
          entitiesRef.current.set(zoneId, entity);
        }

        setDataVersion((version) => version + 1);
      } catch (error) {
        if (!controller.signal.aborted) {
          console.error("OZP zoning failed to load", error);
          emitStatus({
            data: "unavailable",
            message: "OZP zoning data unavailable.",
          });
        }
      } finally {
        window.clearTimeout(wakeTimer);
      }

      return () => {
        handler.destroy();
      };
    })();

    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(wakeTimer);

      if (dataSourceRef.current && viewerRef.current) {
        viewerRef.current.dataSources.remove(dataSourceRef.current, true);
      }

      dataSourceRef.current = null;
      zoneLookupRef.current = [];
      selectedOutlineRef.current = null;
      bufferEntityRef.current = null;
      massingEntityRef.current = null;
      customSiteEntityRef.current = null;
      customSiteOutlineRef.current = null;
      scannerEntitiesRef.current = [];
      entityMap.clear();
      tilesetRef.current = null;
      viewerRef.current?.destroy();
      viewerRef.current = null;
    };
    // The Cesium viewer is intentionally initialized once; props are applied
    // through the smaller update effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    const preset = getDistrictPreset(activeDistrict);

    if (!viewer || !Cesium) return;

    viewer.camera.flyTo({
      destination: Cesium.Cartesian3.fromDegrees(
        preset.lng,
        preset.lat,
        preset.height,
      ),
      orientation: {
        heading: 0,
        pitch: Cesium.Math.toRadians(preset.pitch),
        roll: 0,
      },
      duration: 1.4,
    });
  }, [activeDistrict]);

  useEffect(() => {
    showBuildingsRef.current = showBuildings;

    if (tilesetRef.current) {
      tilesetRef.current.show = showBuildings;
    }
  }, [showBuildings]);

  useEffect(() => {
    const Cesium = cesiumRef.current;
    if (!Cesium) return;

    const filterSet = new Set(zoneFilters);

    for (const entity of entitiesRef.current.values()) {
      if (!entity.polygon) continue;

      const category = String(
        readProperty(entity, "zoneCategory") ?? "undetermined",
      ) as ZoneCategoryKey;
      const meta =
        ZONE_CATEGORIES.find((item) => item.key === category) ??
        ZONE_CATEGORIES[ZONE_CATEGORIES.length - 1];

      entity.show = filterSet.has(category) || entity === selectedEntityRef.current;
      entity.polygon.material = new Cesium.ColorMaterialProperty(
        Cesium.Color.fromCssColorString(meta.color).withAlpha(opacity / 100),
      );
    }
  }, [zoneFilters, opacity, dataVersion]);

  useEffect(() => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || !Cesium || dataVersion === 0) return;

    if (bufferEntityRef.current) {
      viewer.entities.remove(bufferEntityRef.current);
      bufferEntityRef.current = null;
    }

    if (selectedOutlineRef.current) {
      viewer.entities.remove(selectedOutlineRef.current);
      selectedOutlineRef.current = null;
    }

    if (selectedZoneId === null) {
      selectedEntityRef.current = null;
      return;
    }

    const entity = entitiesRef.current.get(selectedZoneId);
    if (!entity?.polygon) return;

    selectedEntityRef.current = entity;
    entity.show = true;

    const selectedFeature = zoneLookupRef.current.find(
      (feature) => Number(feature.properties.id) === selectedZoneId,
    );
    const ring = selectedFeature ? outerRing(selectedFeature.geometry) : null;

    if (ring?.length) {
      selectedOutlineRef.current = viewer.entities.add({
        polyline: {
          positions: ring.map(([ringLng, ringLat]) =>
            Cesium.Cartesian3.fromDegrees(ringLng, ringLat, 120),
          ),
          width: 3,
          material: Cesium.Color.fromCssColorString("#5EEAD4"),
          clampToGround: false,
        },
      });
    }

    const lng = Number(readProperty(entity, "centroidLng"));
    const lat = Number(readProperty(entity, "centroidLat"));

    if (Number.isFinite(lng) && Number.isFinite(lat)) {
      const areaHa = Number(
        selectedFeature?.properties.areaHectares ??
          Number(selectedFeature?.properties.areaSqm ?? 0) / 10_000,
      );
      const radius = Math.sqrt((Math.max(areaHa, 1) * 10_000) / Math.PI);

      bufferEntityRef.current = viewer.entities.add({
        position: Cesium.Cartesian3.fromDegrees(lng, lat, 40),
        ellipse: {
          semiMajorAxis: 1000,
          semiMinorAxis: 1000,
          height: 80,
          material: Cesium.Color.TRANSPARENT,
          outline: true,
          outlineColor: Cesium.Color.fromCssColorString("#5EEAD4"),
          outlineWidth: 2,
        },
      });

      // Frame the parcel itself: a destination placed at the centroid with a
      // pitched camera leaves the target near the bottom edge (and under the
      // legend), so orbit the zone's bounding sphere instead.
      viewer.camera.flyToBoundingSphere(
        new Cesium.BoundingSphere(
          Cesium.Cartesian3.fromDegrees(lng, lat, 0),
          Math.max(radius, 50),
        ),
        {
          offset: new Cesium.HeadingPitchRange(
            0,
            Cesium.Math.toRadians(-50),
            Math.max(900, radius * 5),
          ),
          duration: 0.9,
        },
      );
    }
  }, [selectedZoneId, dataVersion]);

  const massingZoneId = massing?.zoneId ?? null;
  const massingRing = massing?.ring ?? null;
  const massingHeight = massing?.heightM ?? 0;
  const massingRatio = massing?.footprintRatio ?? 1;
  const massingColor = massing?.color ?? "#7DD3FC";

  useEffect(() => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || !Cesium) return;

    const removeMassing = () => {
      if (massingEntityRef.current) {
        viewer.entities.remove(massingEntityRef.current);
        massingEntityRef.current = null;
      }
    };

    let ring: Array<[number, number]> | null = massingRing;
    let centerLng: number | null = null;
    let centerLat: number | null = null;

    if (ring?.length) {
      centerLng = ring.reduce((sum, [lng]) => sum + lng, 0) / ring.length;
      centerLat = ring.reduce((sum, [, lat]) => sum + lat, 0) / ring.length;
    } else if (massingZoneId !== null) {
      const feature = zoneLookupRef.current.find(
        (item) => Number(item.properties.id) === massingZoneId,
      );
      ring = feature ? outerRing(feature.geometry) : null;
      centerLng = feature ? Number(feature.properties.centroidLng) : null;
      centerLat = feature ? Number(feature.properties.centroidLat) : null;
    }

    if (
      !ring?.length ||
      centerLng === null ||
      centerLat === null ||
      !Number.isFinite(centerLng) ||
      !Number.isFinite(centerLat)
    ) {
      removeMassing();
      return;
    }

    // Scale the outline about its centre so the footprint carries exactly the
    // requested share of the site area.
    const scale = Math.sqrt(Math.min(1, Math.max(0.05, massingRatio)));
    const hierarchy = new Cesium.PolygonHierarchy(
      ring.map(([x, y]) =>
        Cesium.Cartesian3.fromDegrees(
          centerLng + (x - centerLng) * scale,
          centerLat + (y - centerLat) * scale,
        ),
      ),
    );
    const color = Cesium.Color.fromCssColorString(massingColor).withAlpha(0.5);

    if (!massingEntityRef.current) {
      massingEntityRef.current = viewer.entities.add({
        polygon: {
          hierarchy,
          height: 0,
          extrudedHeight: massingHeight,
          material: color,
          outline: true,
          outlineColor: Cesium.Color.WHITE.withAlpha(0.6),
        },
      });
    } else {
      const entity = massingEntityRef.current;
      if (entity.polygon) {
        entity.polygon.hierarchy = new Cesium.ConstantProperty(hierarchy);
        entity.polygon.extrudedHeight = new Cesium.ConstantProperty(
          massingHeight,
        );
        entity.polygon.material = new Cesium.ColorMaterialProperty(color);
      }
    }
  }, [
    massingZoneId,
    massingRing,
    massingHeight,
    massingRatio,
    massingColor,
    dataVersion,
  ]);

  useEffect(() => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || !Cesium) return;

    if (customSiteEntityRef.current) {
      viewer.entities.remove(customSiteEntityRef.current);
      customSiteEntityRef.current = null;
    }

    if (customSiteOutlineRef.current) {
      viewer.entities.remove(customSiteOutlineRef.current);
      customSiteOutlineRef.current = null;
    }

    if (!customSiteRing || customSiteRing.length < 3) return;

    const ringPositions = customSiteRing.map(([lng, lat]) =>
      Cesium.Cartesian3.fromDegrees(lng, lat, 8),
    );

    customSiteEntityRef.current = viewer.entities.add({
      polygon: {
        hierarchy: new Cesium.PolygonHierarchy(ringPositions),
        height: 8,
        material: Cesium.Color.fromCssColorString("#5EEAD4").withAlpha(0.12),
      },
    });

    customSiteOutlineRef.current = viewer.entities.add({
      polyline: {
        positions: [
          ...customSiteRing.map(([lng, lat]) =>
            Cesium.Cartesian3.fromDegrees(lng, lat, 16),
          ),
          Cesium.Cartesian3.fromDegrees(
            customSiteRing[0][0],
            customSiteRing[0][1],
            16,
          ),
        ],
        width: 3,
        material: Cesium.Color.fromCssColorString("#5EEAD4"),
        clampToGround: false,
      },
    });
  }, [customSiteRing, dataVersion]);

  useEffect(() => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || !Cesium) return;

    for (const entity of scannerEntitiesRef.current) {
      viewer.entities.remove(entity);
    }
    scannerEntitiesRef.current = [];

    for (const site of scannerSites) {
      scannerEntitiesRef.current.push(
        viewer.entities.add({
          position: Cesium.Cartesian3.fromDegrees(site.lng, site.lat, 30),
          properties: { scannerZoneId: site.zoneId },
          label: {
            text: String(site.rank),
            font: "600 11px system-ui, sans-serif",
            fillColor: Cesium.Color.fromCssColorString("#04231f"),
            showBackground: true,
            backgroundColor:
              Cesium.Color.fromCssColorString("#5EEAD4").withAlpha(0.95),
            backgroundPadding: new Cesium.Cartesian2(5, 3),
            horizontalOrigin: Cesium.HorizontalOrigin.CENTER,
            verticalOrigin: Cesium.VerticalOrigin.CENTER,
            disableDepthTestDistance: Number.POSITIVE_INFINITY,
          },
        }),
      );
    }
  }, [scannerSites, dataVersion]);

  useEffect(() => {
    if (!drawMode) return;

    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || !Cesium) return;

    const ring: Position[] = [];
    const points: CesiumTypes.Entity[] = [];
    let preview: CesiumTypes.Entity | null = null;
    let hover: Position | null = null;
    let finished = false;
    const previousCursor = viewer.canvas.style.cursor;
    viewer.canvas.style.cursor = "crosshair";

    const toPosition = (
      screen: CesiumTypes.Cartesian2,
    ): Position | null => {
      const cartesian = viewer.camera.pickEllipsoid(
        screen,
        Cesium.Ellipsoid.WGS84,
      );
      if (!cartesian) return null;
      const carto = Cesium.Cartographic.fromCartesian(cartesian);
      return [
        Cesium.Math.toDegrees(carto.longitude),
        Cesium.Math.toDegrees(carto.latitude),
      ];
    };

    const distanceM = (a: Position, b: Position) => {
      const lat = ((a[1] + b[1]) / 2) * (Math.PI / 180);
      return Math.hypot(
        (a[0] - b[0]) * 111_320 * Math.cos(lat),
        (a[1] - b[1]) * 110_574,
      );
    };

    const renderPreview = () => {
      const positions = [...ring, ...(hover ? [hover] : [])];
      if (positions.length < 2) return;

      const cartesians = positions.map(([lng, lat]) =>
        Cesium.Cartesian3.fromDegrees(lng, lat, 12),
      );

      if (!preview) {
        preview = viewer.entities.add({
          polyline: {
            positions: cartesians,
            width: 2,
            material: Cesium.Color.fromCssColorString("#5EEAD4"),
            clampToGround: false,
          },
        });
      } else {
        preview.polyline!.positions = new Cesium.ConstantProperty(cartesians);
      }
    };

    const addPoint = (position: Position) => {
      ring.push(position);
      points.push(
        viewer.entities.add({
          position: Cesium.Cartesian3.fromDegrees(
            position[0],
            position[1],
            12,
          ),
          point: {
            pixelSize: 7,
            color: Cesium.Color.WHITE,
            outlineColor: Cesium.Color.fromCssColorString("#5EEAD4"),
            outlineWidth: 2,
            disableDepthTestDistance: Number.POSITIVE_INFINITY,
          },
        }),
      );
      renderPreview();
    };

    const finish = () => {
      if (finished || ring.length < 3) return;
      finished = true;
      onDrawCompleteRef.current?.([...ring]);
    };

    const handler = new Cesium.ScreenSpaceEventHandler(viewer.canvas);

    handler.setInputAction(
      (click: { position: CesiumTypes.Cartesian2 }) => {
        const position = toPosition(click.position);
        if (!position) return;

        if (ring.length >= 3 && distanceM(position, ring[0]) < 25) {
          finish();
          return;
        }

        addPoint(position);
      },
      Cesium.ScreenSpaceEventType.LEFT_CLICK,
    );

    handler.setInputAction(
      (move: { endPosition: CesiumTypes.Cartesian2 }) => {
        hover = toPosition(move.endPosition);
        renderPreview();
      },
      Cesium.ScreenSpaceEventType.MOUSE_MOVE,
    );

    handler.setInputAction(() => {
      if (ring.length >= 3) {
        const last = ring[ring.length - 1];
        const previous = ring[ring.length - 2];
        // A double-click fires LEFT_CLICK first; drop the duplicate vertex.
        if (previous && distanceM(last, previous) < 15) {
          ring.pop();
          const duplicate = points.pop();
          if (duplicate) viewer.entities.remove(duplicate);
        }
      }
      finish();
    }, Cesium.ScreenSpaceEventType.LEFT_DOUBLE_CLICK);

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onDrawCancelRef.current?.();
    };
    window.addEventListener("keydown", onKey);

    return () => {
      handler.destroy();
      window.removeEventListener("keydown", onKey);
      if (preview) viewer.entities.remove(preview);
      for (const point of points) viewer.entities.remove(point);
      viewer.canvas.style.cursor = previousCursor;
    };
  }, [drawMode]);

  return (
    <div
      ref={containerRef}
      className="absolute inset-0"
      aria-label="Interactive 3D map of Hong Kong statutory zoning"
    >
      {hovered ? (
        <div
          className="pointer-events-none absolute z-20 rounded-lg border border-white/15 bg-slate-950/90 px-2.5 py-1.5 text-xs text-slate-100 shadow-xl backdrop-blur"
          style={{ left: hovered.x + 14, top: hovered.y + 14 }}
        >
          <span className="font-semibold">{hovered.zoneCode}</span>
          <span className="ml-1.5 text-slate-400">
            {hovered.zoneCategory}
          </span>
        </div>
      ) : null}
    </div>
  );
}
