export const CESIUM_VERSION = "1.147.0";
export const CESIUM_BASE_URL = `https://cdn.jsdelivr.net/npm/cesium@${CESIUM_VERSION}/Build/Cesium/`;

// Public CSDI sample key published in the HKSAR 3D Spatial Data API docs.
export const CSDI_BUILDING_TILESET_URL =
  "https://data.map.gov.hk/api/3d-data/3dtiles/f2/tileset.json?key=3967f8f365694e0798af3e7678509421";

export type DistrictPreset = {
  id: string;
  name: string;
  shortName: string;
  lng: number;
  lat: number;
  height: number;
  pitch: number;
};

export const DISTRICT_PRESETS: DistrictPreset[] = [
  {
    id: "san-tin",
    name: "San Tin Technopole",
    shortName: "San Tin",
    lng: 114.075,
    lat: 22.47,
    height: 4000,
    pitch: -48,
  },
  {
    id: "kwu-tung-north",
    name: "Kwu Tung North",
    shortName: "Kwu Tung North",
    lng: 114.12,
    lat: 22.505,
    height: 4500,
    pitch: -48,
  },
  {
    id: "north-district",
    name: "North District",
    shortName: "North District",
    lng: 114.125,
    lat: 22.46,
    height: 8000,
    pitch: -60,
  },
  {
    id: "hung-shui-kiu",
    name: "Hung Shui Kiu / Ha Tsuen",
    shortName: "Hung Shui Kiu",
    lng: 113.995,
    lat: 22.443,
    height: 4500,
    pitch: -48,
  },
];

export function getDistrictPreset(id: string | null | undefined) {
  return DISTRICT_PRESETS.find((district) => district.id === id) ?? DISTRICT_PRESETS[0];
}
