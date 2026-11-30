export type MapStatus = {
  tiles: "loading" | "ready" | "unavailable";
  data: "loading" | "waking" | "api" | "fallback" | "unavailable";
  message?: string;
};

export type HoveredZone = {
  zoneCode: string;
  zoneCategory: string;
  x: number;
  y: number;
};

/** A hypothetical building envelope drawn over the selected parcel or site. */
export type MassingOverlay = {
  heightM: number;
  /** Fraction of the site area covered by the footprint, 0.05–1. */
  footprintRatio: number;
  color: string;
  /** Parcel selection: resolve the ring from the loaded OZP feature. */
  zoneId?: number;
  /** Custom site: use the drawn ring directly. */
  ring?: Array<[number, number]>;
};

/** A ranked site returned by the opportunity scanner. */
export type RankedSitePin = {
  zoneId: number;
  rank: number;
  score: number;
  lng: number;
  lat: number;
};
