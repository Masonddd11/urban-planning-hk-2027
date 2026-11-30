import { ZONE_CATEGORIES, type ZoneCategoryKey } from "./zone-colors";

const BASE_CODE_RULES: Array<[RegExp, string]> = [
  [/^R\(A\)/i, "R(A)"],
  [/^R\(B\)/i, "R(B)"],
  [/^R\(C\)/i, "R(C)"],
  [/^R\(D\)/i, "R(D)"],
  [/^G\/IC/i, "G/IC"],
  [/^C\/R/i, "C/R"],
  [/^CDA/i, "CDA"],
  [/^REC/i, "REC"],
  [/^OU/i, "OU"],
  [/^AGR/i, "AGR"],
  [/^CA/i, "CA"],
  [/^GB/i, "GB"],
  [/^V/i, "V"],
  [/^C/i, "C"],
  [/^I(\(|$)/i, "I"],
  [/^O/i, "O"],
  [/^U$/i, "U"],
  [/^MRDJ|^DRCH|^RICH/i, "INFRA"],
];

export function baseZoneCode(raw: string): string {
  for (const [pattern, base] of BASE_CODE_RULES) {
    if (pattern.test(raw)) return base;
  }

  return raw;
}

export function categorizeZone(
  rawCode: string,
  descEng?: string | null,
  spuseEng?: string | null,
): ZoneCategoryKey {
  const base = baseZoneCode(rawCode);

  if (base === "OU") {
    if (rawCode.toUpperCase().startsWith("OU(A)")) return "open-space";

    const detail = `${descEng ?? ""} ${spuseEng ?? ""}`.toUpperCase();

    if (/AMENITY|NATURE PARK|OPEN SPACE/.test(detail)) return "open-space";
    if (
      /INNOVATION|TECHNOLOGY|RESEARCH|LOGISTICS|INDUSTRIAL|INDUSTRY PARK|ENTERPRISE/.test(
        detail,
      )
    ) {
      return "industrial";
    }
    if (/COMMERCIAL/.test(detail)) return "commercial";
    if (/RESIDENTIAL/.test(detail)) return "residential";
    return "undetermined";
  }

  switch (base) {
    case "R(A)":
    case "R(B)":
    case "R(C)":
    case "R(D)":
    case "V":
      return "residential";
    case "I":
      return "industrial";
    case "C":
    case "C/R":
    case "CDA":
      return "commercial";
    case "G/IC":
      return "gic";
    case "GB":
    case "CA":
    case "AGR":
      return "green";
    case "O":
    case "REC":
      return "open-space";
    default:
      return "undetermined";
  }
}

export function categoryForCode(code: string): ZoneCategoryKey {
  return categorizeZone(code);
}

export function categoryMeta(key: ZoneCategoryKey) {
  return ZONE_CATEGORIES.find((category) => category.key === key);
}
