import type {
  AdjacentConstraint,
  LandUseSlice,
  TransitAccess,
  ZoneDetail,
} from "./spatial";

export type ZoneDetailsResponse = {
  zone: ZoneDetail;
  landUseMix1km: LandUseSlice[];
  landUseMix2km: LandUseSlice[];
  adjacentConstraints: AdjacentConstraint[];
  transitAccess: TransitAccess;
};

export type RezoneDelta = {
  category: string;
  label: string;
  color: string;
  before: number;
  after: number;
  delta: number;
};

export type RezoneResponse = {
  parcelId: number;
  proposedCategory: string;
  before1km: LandUseSlice[];
  after1km: LandUseSlice[];
  before2km: LandUseSlice[];
  after2km: LandUseSlice[];
  deltas: {
    oneKm: RezoneDelta[];
    twoKm: RezoneDelta[];
  };
};
