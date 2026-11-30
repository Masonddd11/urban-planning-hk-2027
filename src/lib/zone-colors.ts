export const ZONE_CATEGORIES = [
  {
    key: "residential",
    label: "Residential",
    color: "#F4A261",
    codes: ["R(A)", "R(B)", "R(C)", "V"],
  },
  {
    key: "industrial",
    label: "Industrial / I&T",
    color: "#6D597A",
    codes: ["I", "OU(I&T)", "OU(Logistics)"],
  },
  {
    key: "commercial",
    label: "Commercial / Mixed",
    color: "#E76F51",
    codes: ["C", "CDA"],
  },
  {
    key: "gic",
    label: "G/IC",
    color: "#457B9D",
    codes: ["G/IC"],
  },
  {
    key: "green",
    label: "Green Belt / Agri",
    color: "#2A9D8F",
    codes: ["GB", "CA", "AGR", "CPA"],
  },
  {
    key: "open-space",
    label: "Open Space",
    color: "#8AB17D",
    codes: ["O"],
  },
  {
    key: "undetermined",
    label: "Rural / Undetermined",
    color: "#E9C46A",
    codes: ["U"],
  },
] as const;

export type ZoneCategory = (typeof ZONE_CATEGORIES)[number];
export type ZoneCategoryKey = ZoneCategory["key"];
