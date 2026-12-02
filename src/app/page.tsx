"use client";

import dynamic from "next/dynamic";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import ParcelInspector from "@/components/advisor/ParcelInspector";
import CustomSitePanel from "@/components/advisor/CustomSitePanel";
import SiteScannerPanel from "@/components/scanner/SiteScannerPanel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { DebateResponse } from "@/lib/advisor-agents";
import { buildFeasibilityBrief } from "@/lib/brief";
import type { RankedSite } from "@/lib/scanner-query";
import DistrictSwitcher from "@/components/map/DistrictSwitcher";
import DrawSiteControl from "@/components/map/DrawSiteControl";
import ZoneLegend from "@/components/map/ZoneLegend";
import type { AdvisorResponse } from "@/lib/advisor-schema";
import type { RezoneResponse, ZoneDetailsResponse } from "@/lib/api-types";
import { getDistrictPreset } from "@/lib/map-config";
import type { MapStatus } from "@/lib/map-types";
import { cn } from "@/lib/utils";
import {
  assessMassing,
  formatArea,
  ringAreaSqm,
  templateDefaults,
  templateForCategory,
  type MassingTemplateKey,
} from "@/lib/planning-math";
import type { CustomSiteAnalysis } from "@/lib/site";
import { ZONE_CATEGORIES, type ZoneCategoryKey } from "@/lib/zone-colors";

const CityMapCanvas = dynamic(
  () => import("@/components/map/CityMapCanvas"),
  {
    ssr: false,
    loading: () => (
      <div className="absolute inset-0 grid place-items-center bg-slate-950">
        <div className="text-center">
          <div className="mx-auto size-8 animate-spin rounded-full border-2 border-white/10 border-t-teal-300" />
          <p className="mt-3 text-xs text-slate-500">Preparing 3D workspace...</p>
        </div>
      </div>
    ),
  },
);

function isZoneCategory(value: string | null): value is ZoneCategoryKey {
  return Boolean(value) && ZONE_CATEGORIES.some((item) => item.key === value);
}

function parseParcelId(value: string | null) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

type MassingState = {
  zoneId: number;
  template: MassingTemplateKey;
  storeys: number;
  coverage: number;
  visible: boolean;
};

function WorkspaceFallback() {
  return (
    <div className="grid h-dvh place-items-center bg-slate-950">
      <div className="text-center">
        <div className="mx-auto size-8 animate-spin rounded-full border-2 border-white/10 border-t-teal-300" />
        <p className="mt-3 text-xs text-slate-500">Loading planning workspace...</p>
      </div>
    </div>
  );
}

function PlanningWorkspace() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const initialDistrict = getDistrictPreset(searchParams.get("district")).id;
  const initialParcel = parseParcelId(searchParams.get("parcel"));
  const initialProposed = searchParams.get("proposed");
  const initialCategory = isZoneCategory(initialProposed)
    ? initialProposed
    : null;

  const [activeDistrict, setActiveDistrict] = useState(initialDistrict);
  const [selectedZoneId, setSelectedZoneId] = useState<number | null>(
    initialParcel,
  );
  const [zoneFilters, setZoneFilters] = useState<ZoneCategoryKey[]>(
    ZONE_CATEGORIES.map((category) => category.key),
  );
  const [opacity, setOpacity] = useState(55);
  const [showBuildings, setShowBuildings] = useState(true);
  const [mapStatus, setMapStatus] = useState<MapStatus>({
    tiles: "loading",
    data: "loading",
  });

  const [zoneDetails, setZoneDetails] = useState<ZoneDetailsResponse | null>(
    null,
  );
  const [detailLoading, setDetailLoading] = useState(Boolean(initialParcel));
  const [detailError, setDetailError] = useState<string | null>(null);

  const [userQuery, setUserQuery] = useState("");
  const [advisor, setAdvisor] = useState<AdvisorResponse | null>(null);
  const [advisorLoading, setAdvisorLoading] = useState(false);
  const [advisorError, setAdvisorError] = useState<string | null>(null);

  const [proposedCategory, setProposedCategory] =
    useState<ZoneCategoryKey | null>(initialCategory);
  const [rezone, setRezone] = useState<RezoneResponse | null>(null);
  const [isSimulating, setIsSimulating] = useState(false);
  const [isSavingScenario, setIsSavingScenario] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [scenarioRefreshKey, setScenarioRefreshKey] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [massingOverride, setMassingOverride] = useState<MassingState | null>(
    null,
  );
  const [drawMode, setDrawMode] = useState(false);
  const [customSite, setCustomSite] = useState<{
    ring: Array<[number, number]>;
    areaSqm: number;
  } | null>(null);
  const [siteAnalysis, setSiteAnalysis] = useState<CustomSiteAnalysis | null>(
    null,
  );
  const [siteLoading, setSiteLoading] = useState(false);
  const [siteError, setSiteError] = useState<string | null>(null);
  const [siteQuery, setSiteQuery] = useState("");
  const [debate, setDebate] = useState<DebateResponse | null>(null);
  const [debateLoading, setDebateLoading] = useState(false);
  const [debateError, setDebateError] = useState<string | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerSites, setScannerSites] = useState<RankedSite[]>([]);
  const toastTimerRef = useRef<number | null>(null);
  const autoSimulatedRef = useRef(false);

  const showToast = (message: string) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast(message);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const params = new URLSearchParams();
    params.set("district", activeDistrict);

    if (selectedZoneId !== null) {
      params.set("parcel", String(selectedZoneId));
    }

    if (selectedZoneId !== null && proposedCategory) {
      params.set("mode", "simulate");
      params.set("proposed", proposedCategory);
    }

    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }, [activeDistrict, pathname, proposedCategory, router, selectedZoneId]);

  useEffect(() => {
    if (selectedZoneId === null) {
      return;
    }

    const controller = new AbortController();

    fetch(`/api/v1/zones/${selectedZoneId}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) {
          const payload = (await response.json().catch(() => null)) as
            | { message?: string }
            | null;
          throw new Error(
            payload?.message ?? `Parcel request failed (${response.status})`,
          );
        }

        return response.json() as Promise<ZoneDetailsResponse>;
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        setZoneDetails(data);
        setDetailLoading(false);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setDetailError(
          error instanceof Error ? error.message : "Could not load parcel.",
        );
        setDetailLoading(false);
      });

    return () => controller.abort();
  }, [selectedZoneId]);

  const massingBase = useMemo<MassingState | null>(() => {
    if (customSite) {
      const dominant = siteAnalysis?.composition.find(
        (slice) => slice.label !== "Outside OZP",
      )?.category;
      const template = dominant ? templateForCategory(dominant) : "mixed";
      const defaults = templateDefaults(template);
      return {
        zoneId: -1,
        template,
        storeys: defaults.storeys,
        coverage: defaults.coveragePct,
        visible: false,
      };
    }

    if (!zoneDetails) return null;
    const template = templateForCategory(zoneDetails.zone.zoneCategory);
    const defaults = templateDefaults(template);
    return {
      zoneId: zoneDetails.zone.id,
      template,
      storeys: defaults.storeys,
      coverage: defaults.coveragePct,
      visible: false,
    };
  }, [customSite, siteAnalysis, zoneDetails]);

  // An override only applies to the zone it was made for. Selecting another
  // parcel falls back to that zone's template defaults without an effect.
  const massingState =
    massingOverride &&
    massingBase &&
    massingOverride.zoneId === massingBase.zoneId
      ? massingOverride
      : massingBase;

  const massingTemplate = massingState?.template ?? "mixed";
  const massingStoreys =
    massingState?.storeys ?? templateDefaults("mixed").storeys;
  const massingCoverage =
    massingState?.coverage ?? templateDefaults("mixed").coveragePct;
  const showMassing = massingState?.visible ?? false;

  const updateMassing = (patch: Partial<Omit<MassingState, "zoneId">>) => {
    if (!massingState) return;
    setMassingOverride({ ...massingState, ...patch });
  };

  const siteAreaSqm =
    customSite?.areaSqm ?? zoneDetails?.zone.areaSqm ?? 0;

  const scannerPins = useMemo(
    () =>
      scannerSites.map((site, index) => ({
        zoneId: site.parcelId,
        rank: index + 1,
        score: site.suitabilityScore,
        lng: site.lng,
        lat: site.lat,
      })),
    [scannerSites],
  );

  const massingMetrics = useMemo(
    () =>
      assessMassing({
        siteAreaSqm,
        template: massingTemplate,
        storeys: massingStoreys,
        coveragePct: massingCoverage,
      }),
    [siteAreaSqm, massingTemplate, massingStoreys, massingCoverage],
  );

  const massingOverlay = useMemo(() => {
    if (!showMassing) return null;

    if (customSite) {
      return {
        ring: customSite.ring,
        heightM: massingMetrics.heightM,
        footprintRatio: massingCoverage / 100,
        color: "#7DD3FC",
      };
    }

    if (zoneDetails) {
      return {
        zoneId: zoneDetails.zone.id,
        heightM: massingMetrics.heightM,
        footprintRatio: massingCoverage / 100,
        color: "#7DD3FC",
      };
    }

    return null;
  }, [
    showMassing,
    customSite,
    zoneDetails,
    massingMetrics.heightM,
    massingCoverage,
  ]);

  const handleMassingTemplateChange = (template: MassingTemplateKey) => {
    if (!massingState) return;
    const defaults = templateDefaults(template);
    setMassingOverride({
      ...massingState,
      template,
      storeys: defaults.storeys,
      coverage: defaults.coveragePct,
    });
  };

  const handleDistrictChange = (id: string) => {
    setActiveDistrict(id);
    setSelectedZoneId(null);
    setZoneDetails(null);
    setDetailLoading(false);
    setDetailError(null);
    setAdvisor(null);
    setAdvisorError(null);
    setProposedCategory(null);
    setRezone(null);
    setSaveMessage(null);
    setCustomSite(null);
    setSiteAnalysis(null);
    setSiteError(null);
    setDrawMode(false);
    setDebate(null);
    setDebateError(null);
    autoSimulatedRef.current = false;
  };

  const handleSelectZone = (id: number | null) => {
    setSelectedZoneId(id);
    setZoneDetails(null);
    setDetailLoading(id !== null);
    setDetailError(null);
    setAdvisor(null);
    setAdvisorError(null);
    setProposedCategory(null);
    setRezone(null);
    setSaveMessage(null);
    autoSimulatedRef.current = false;

    if (id !== null) {
      setCustomSite(null);
      setSiteAnalysis(null);
      setSiteError(null);
      setDrawMode(false);
      setDebate(null);
      setDebateError(null);
    }

    if (id === null) {
      setDetailLoading(false);
      showToast(
        "No statutory OZP parcel loaded here — try a highlighted Northern Metropolis zone.",
      );
    }
  };

  const handleCloseInspector = () => {
    setSelectedZoneId(null);
    setZoneDetails(null);
    setDetailLoading(false);
    setDetailError(null);
    setAdvisor(null);
    setAdvisorError(null);
    setProposedCategory(null);
    setRezone(null);
    setSaveMessage(null);
    setDebate(null);
    setDebateError(null);
    autoSimulatedRef.current = false;
  };

  const runSiteAnalysis = useCallback(
    async (ring: Array<[number, number]>, query: string) => {
      setSiteLoading(true);
      setSiteError(null);

      try {
        const response = await fetch("/api/v1/analyze-custom-site", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            polygon: { type: "Polygon", coordinates: [ring] },
            userQuery: query.trim(),
          }),
        });
        const payload = (await response.json().catch(() => null)) as
          | (CustomSiteAnalysis & { message?: string })
          | { message?: string }
          | null;

        if (!response.ok) {
          throw new Error(
            payload?.message ?? `Site analysis failed (${response.status})`,
          );
        }

        setSiteAnalysis(payload as CustomSiteAnalysis);
      } catch (error) {
        setSiteError(
          error instanceof Error ? error.message : "Site analysis failed.",
        );
      } finally {
        setSiteLoading(false);
      }
    },
    [],
  );

  const handleDrawComplete = useCallback(
    (ring: Array<[number, number]>) => {
      const areaSqm = ringAreaSqm(ring);

      setDrawMode(false);
      setCustomSite({ ring, areaSqm });
      setSiteAnalysis(null);
      setSiteQuery("");
      setSiteError(null);

      setSelectedZoneId(null);
      setZoneDetails(null);
      setDetailLoading(false);
      setDetailError(null);
      setAdvisor(null);
      setAdvisorError(null);
      setProposedCategory(null);
      setRezone(null);
      setSaveMessage(null);
      setDebate(null);
      setDebateError(null);
      autoSimulatedRef.current = false;

      void runSiteAnalysis(ring, "");
    },
    [runSiteAnalysis],
  );

  const handleClearSite = () => {
    setCustomSite(null);
    setSiteAnalysis(null);
    setSiteError(null);
    setDrawMode(false);
    setDebate(null);
    setDebateError(null);
  };

  const askSiteAdvisor = () => {
    if (!customSite || siteLoading) return;
    void runSiteAnalysis(customSite.ring, siteQuery);
  };

  const runDebate = useCallback(async () => {
    if (debateLoading) return;

    const query = customSite ? siteQuery : userQuery;
    const body = customSite
      ? {
          polygon: { type: "Polygon", coordinates: [customSite.ring] },
          userQuery: query.trim(),
        }
      : selectedZoneId !== null
        ? { parcelId: selectedZoneId, userQuery: query.trim() }
        : null;

    if (!body) return;

    setDebateLoading(true);
    setDebateError(null);
    setDebate(null);

    try {
      const response = await fetch("/api/v1/planning-debate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = (await response.json().catch(() => null)) as
        | (DebateResponse & { message?: string })
        | { message?: string }
        | null;

      if (!response.ok) {
        throw new Error(
          payload?.message ?? `Review failed (${response.status})`,
        );
      }

      setDebate(payload as DebateResponse);
    } catch (error) {
      setDebateError(
        error instanceof Error ? error.message : "Review failed.",
      );
    } finally {
      setDebateLoading(false);
    }
  }, [customSite, debateLoading, selectedZoneId, siteQuery, userQuery]);

  const downloadBrief = (markdown: string, filename: string) => {
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const exportParcelBrief = () => {
    if (!zoneDetails) return;

    const text = buildFeasibilityBrief({
      kind: "parcel",
      title: `${zoneDetails.zone.planNo} · ${zoneDetails.zone.zoneCode}`,
      planNo: zoneDetails.zone.planNo,
      zoneCode: zoneDetails.zone.zoneCode,
      areaHectares: zoneDetails.zone.areaHectares,
      composition: zoneDetails.landUseMix1km.map((slice) => ({
        label: slice.label,
        percent: slice.percent,
      })),
      constraints: zoneDetails.adjacentConstraints,
      transit: zoneDetails.transitAccess,
      terrain: {
        avgSlopeDeg: zoneDetails.zone.avgSlopeDeg,
        maxSlopeDeg: zoneDetails.zone.maxSlopeDeg,
      },
      massing: massingMetrics,
      advisor,
      debate,
      query: userQuery,
      generatedAt: new Date().toISOString(),
    });

    const slug = `${zoneDetails.zone.planNo}-${zoneDetails.zone.zoneCode}`
      .replace(/[^a-z0-9]+/gi, "-")
      .replace(/^-|-$/g, "");

    downloadBrief(text, `${slug}-feasibility-brief.md`);
  };

  const exportSiteBrief = () => {
    if (!siteAnalysis) return;

    const siteMassing = assessMassing({
      siteAreaSqm: siteAnalysis.site.areaSqm,
      template: massingTemplate,
      storeys: massingStoreys,
      coveragePct: massingCoverage,
    });

    const text = buildFeasibilityBrief({
      kind: "site",
      title: `Drawn site · ${siteAnalysis.site.areaHectares.toFixed(1)} ha`,
      planNo: "Multi-zone / drawn boundary",
      zoneCode: "Custom site",
      areaHectares: siteAnalysis.site.areaHectares,
      composition: siteAnalysis.composition.map((slice) => ({
        label: slice.label,
        percent: slice.percent,
      })),
      zones: siteAnalysis.zones.map((zone) => ({
        zoneCode: zone.zoneCode,
        planNo: zone.planNo,
        sharePct: zone.sharePct,
      })),
      constraints: siteAnalysis.constraints,
      transit: siteAnalysis.transitAccess,
      terrain: {
        avgSlopeDeg: siteAnalysis.terrain.avgSlopeDeg,
        maxSlopeDeg: siteAnalysis.terrain.maxSlopeDeg,
      },
      massing: siteMassing,
      advisor: siteAnalysis.advisor,
      debate,
      query: siteQuery,
      generatedAt: new Date().toISOString(),
    });

    downloadBrief(text, "custom-site-feasibility-brief.md");
  };

  const askAdvisor = useCallback(async () => {
    if (!selectedZoneId || advisorLoading) return;

    setAdvisorLoading(true);
    setAdvisorError(null);
    setAdvisor(null);

    try {
      const response = await fetch("/api/v1/analyze-parcel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          parcelId: selectedZoneId,
          userQuery: userQuery.trim(),
        }),
      });
      const payload = (await response.json().catch(() => null)) as
        | (AdvisorResponse & { message?: string })
        | { message?: string }
        | null;

      if (!response.ok) {
        throw new Error(payload?.message ?? `Advisor failed (${response.status})`);
      }

      setAdvisor(payload as AdvisorResponse);
    } catch (error) {
      setAdvisorError(
        error instanceof Error ? error.message : "Advisor analysis failed.",
      );
    } finally {
      setAdvisorLoading(false);
    }
  }, [advisorLoading, selectedZoneId, userQuery]);

  const simulateRezone = useCallback(async () => {
    if (!selectedZoneId || !proposedCategory || isSimulating) return;

    autoSimulatedRef.current = true;
    setIsSimulating(true);
    setRezone(null);
    setSaveMessage(null);

    try {
      const response = await fetch("/api/v1/simulate-rezone", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          parcelId: selectedZoneId,
          proposedCategory,
        }),
      });
      const payload = (await response.json().catch(() => null)) as
        | (RezoneResponse & { message?: string })
        | { message?: string }
        | null;

      if (!response.ok) {
        throw new Error(
          payload?.message ?? `Simulation failed (${response.status})`,
        );
      }

      setRezone(payload as RezoneResponse);
    } catch (error) {
      setSaveMessage(
        error instanceof Error ? error.message : "Rezoning simulation failed.",
      );
    } finally {
      setIsSimulating(false);
    }
  }, [isSimulating, proposedCategory, selectedZoneId]);

  useEffect(() => {
    if (
      autoSimulatedRef.current ||
      !zoneDetails ||
      !proposedCategory ||
      searchParams.get("mode") !== "simulate"
    ) {
      return;
    }

    autoSimulatedRef.current = true;
    void simulateRezone();
  }, [proposedCategory, searchParams, simulateRezone, zoneDetails]);

  const saveScenario = async () => {
    if (!selectedZoneId || !advisor || isSavingScenario) return;

    setIsSavingScenario(true);
    setSaveMessage(null);

    try {
      const response = await fetch("/api/v1/scenarios", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          parcelId: selectedZoneId,
          userQuery,
          aiRecommendation: advisor.advisor,
        }),
      });

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as
          | { message?: string }
          | null;
        throw new Error(payload?.message ?? "Could not save scenario.");
      }

      setSaveMessage("Scenario saved.");
      setScenarioRefreshKey((key) => key + 1);
    } catch (error) {
      setSaveMessage(
        error instanceof Error ? error.message : "Could not save scenario.",
      );
    } finally {
      setIsSavingScenario(false);
    }
  };

  const toggleCategory = (key: ZoneCategoryKey) => {
    setZoneFilters((current) =>
      current.includes(key)
        ? current.filter((item) => item !== key)
        : [...current, key],
    );
  };

  const showAll = () => {
    setZoneFilters(ZONE_CATEGORIES.map((category) => category.key));
  };

  const statusTone =
    mapStatus.data === "fallback" || mapStatus.tiles === "unavailable"
      ? "bg-amber-300/10 text-amber-100"
      : "bg-black/45 text-slate-300";

  const massingProps = {
    metrics: massingMetrics,
    template: massingTemplate,
    onTemplateChange: handleMassingTemplateChange,
    storeys: massingStoreys,
    onStoreysChange: (value: number) => updateMassing({ storeys: value }),
    coverage: massingCoverage,
    onCoverageChange: (value: number) => updateMassing({ coverage: value }),
    visible: showMassing,
    onVisibleChange: (value: boolean) => updateMassing({ visible: value }),
  };

  const debateProps = {
    response: debate,
    loading: debateLoading,
    error: debateError,
    onRun: runDebate,
  };

  return (
    <main className="relative h-dvh w-full overflow-hidden bg-slate-950 text-slate-100">
      <CityMapCanvas
        activeDistrict={activeDistrict}
        zoneFilters={zoneFilters}
        opacity={opacity}
        showBuildings={showBuildings}
        selectedZoneId={selectedZoneId}
        massing={massingOverlay}
        drawMode={drawMode}
        customSiteRing={customSite?.ring ?? null}
        scannerSites={scannerPins}
        onDrawComplete={handleDrawComplete}
        onDrawCancel={() => setDrawMode(false)}
        onSelectZone={handleSelectZone}
        onStatusChange={setMapStatus}
      />

      <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between gap-4 p-4">
        <div className="flex items-start justify-between gap-4">
          <DistrictSwitcher
            activeDistrict={activeDistrict}
            onDistrictChange={handleDistrictChange}
          />

          <div className="pointer-events-none absolute left-1/2 top-4 -translate-x-1/2">
            <Badge
              variant="outline"
              className={cn(
                "h-7 gap-2 rounded-full border-0 px-3 text-[9.5px] tracking-[-0.005em] shadow-[0_10px_30px_-16px_rgba(0,0,0,0.9)] backdrop-blur-xl",
                statusTone,
              )}
              role="status"
              aria-live="polite"
            >
              <span
                className={`size-1.5 rounded-full ${
                  mapStatus.tiles === "ready"
                    ? "bg-emerald-300"
                    : mapStatus.tiles === "unavailable"
                      ? "bg-amber-300"
                      : "animate-pulse bg-slate-400 motion-reduce:animate-none"
                }`}
              />
              <span>
                {mapStatus.tiles === "ready"
                  ? "CSDI 3D buildings live"
                  : mapStatus.tiles === "unavailable"
                    ? "2.5D zoning view"
                    : "Streaming 3D buildings"}
              </span>
              <span className="h-3 w-px bg-white/10" />
              <span>
                {mapStatus.data === "api"
                  ? "OZP API live"
                  : mapStatus.data === "fallback"
                    ? "OZP fallback"
                    : mapStatus.data === "waking"
                      ? "Waking spatial database..."
                      : mapStatus.data === "unavailable"
                        ? "OZP unavailable"
                        : "Loading OZP zones"}
              </span>
            </Badge>
          </div>
        </div>

        <div className="flex items-end justify-between gap-4">
          <ZoneLegend
            zoneFilters={zoneFilters}
            onToggleCategory={toggleCategory}
            onShowAll={showAll}
            opacity={opacity}
            onOpacityChange={setOpacity}
            showBuildings={showBuildings}
            onToggleBuildings={() => setShowBuildings((value) => !value)}
          />
        </div>
      </div>

      {mapStatus.data === "loading" || mapStatus.data === "waking" ? (
        <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center">
          <Card className="hud-material flex flex-row items-center rounded-[16px] px-4 ring-0 [--card-spacing:0.75rem]">
            <div className="size-5 animate-spin rounded-full border-2 border-white/10 border-t-teal-300 motion-reduce:animate-none" />
            <div>
              <p className="text-xs font-medium text-slate-200">
                {mapStatus.data === "waking"
                  ? "Waking spatial database..."
                  : "Loading OZP zoning layers"}
              </p>
              <p className="mt-0.5 text-[10px] text-slate-500">
                {mapStatus.data === "waking"
                  ? "First request after idle can take a few seconds."
                  : "Streaming buildings and statutory polygons."}
              </p>
            </div>
          </Card>
        </div>
      ) : null}

      {mapStatus.message ? (
        <div className="pointer-events-none absolute bottom-4 left-1/2 z-20 -translate-x-1/2 rounded-full border border-amber-300/20 bg-amber-300/10 px-3 py-1.5 text-[10px] text-amber-100/90 backdrop-blur">
          {mapStatus.message}
        </div>
      ) : null}

      {toast ? (
        <div className="pointer-events-none absolute bottom-20 left-1/2 z-40 -translate-x-1/2 rounded-[10px] bg-black/70 px-3.5 py-2 text-[10.5px] text-slate-200 shadow-[0_12px_30px_-16px_rgba(0,0,0,0.9)] backdrop-blur-xl">
          {toast}
        </div>
      ) : null}

      {selectedZoneId !== null ? (
        <div className="pointer-events-none absolute bottom-4 right-4 top-4 z-30 flex w-full max-w-[460px] justify-end">
          <div className="pointer-events-auto max-h-full w-full">
            <ParcelInspector
              key={zoneDetails?.zone.id ?? `loading-${selectedZoneId}`}
              details={zoneDetails}
              loading={detailLoading}
              error={detailError}
              onClose={handleCloseInspector}
              userQuery={userQuery}
              onUserQueryChange={setUserQuery}
              onAskAdvisor={askAdvisor}
              advisorLoading={advisorLoading}
              advisor={advisor}
              advisorError={advisorError}
              onRetryAdvisor={askAdvisor}
              proposedCategory={proposedCategory}
              onProposedCategoryChange={(category) => {
                setProposedCategory(category);
                setRezone(null);
                setSaveMessage(null);
              }}
              onSimulate={simulateRezone}
              isSimulating={isSimulating}
              rezone={rezone}
              onResetRezone={() => {
                setProposedCategory(null);
                setRezone(null);
                setSaveMessage(null);
              }}
              onSaveScenario={saveScenario}
              isSavingScenario={isSavingScenario}
              saveMessage={saveMessage}
              scenarioRefreshKey={scenarioRefreshKey}
              massing={massingProps}
              debate={debateProps}
              onExportBrief={exportParcelBrief}
            />
          </div>
        </div>
      ) : null}

      {customSite ? (
        <div className="pointer-events-none absolute bottom-4 right-4 top-4 z-30 flex w-full max-w-[440px] justify-end">
          <div className="pointer-events-auto max-h-full w-full">
            <CustomSitePanel
              areaSqm={customSite.areaSqm}
              vertexCount={customSite.ring.length}
              analysis={siteAnalysis}
              loading={siteLoading}
              error={siteError}
              query={siteQuery}
              onQueryChange={setSiteQuery}
              onAsk={askSiteAdvisor}
              onRetry={() => {
                if (customSite) {
                  void runSiteAnalysis(customSite.ring, siteQuery);
                }
              }}
              onClose={handleClearSite}
              massing={massingProps}
              debate={debateProps}
              onExportBrief={exportSiteBrief}
            />
          </div>
        </div>
      ) : null}

      <div className="pointer-events-none absolute bottom-5 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2">
        <Button
          type="button"
          variant="hud-material"
          size="lg"
          onClick={() => setScannerOpen(true)}
          className="pointer-events-auto flex h-9 items-center gap-2 rounded-full px-3.5 text-[11px] font-medium"
        >
          <svg width="11" height="11" viewBox="0 0 11 11" fill="none" aria-hidden="true">
            <circle cx="4.6" cy="4.6" r="3.1" stroke="currentColor" strokeWidth="1.1" />
            <path d="M6.8 6.8 9.3 9.3" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />
          </svg>
          Find sites
        </Button>

        <DrawSiteControl
          drawMode={drawMode}
          siteLabel={customSite ? formatArea(customSite.areaSqm) : null}
          onStart={() => {
            setDrawMode(true);
            handleCloseInspector();
          }}
          onCancel={() => setDrawMode(false)}
          onClear={handleClearSite}
        />
      </div>

      <SiteScannerPanel
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onResults={setScannerSites}
        onSelect={handleSelectZone}
      />
    </main>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<WorkspaceFallback />}>
      <PlanningWorkspace />
    </Suspense>
  );
}
