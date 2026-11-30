/**
 * Illustrative development pro-forma. Every price, cost and yield is a user
 * assumption with a placeholder default — none of these are market appraisals
 * or government valuations. Hong Kong planning uses m² while real-estate
 * finance uses ft², so conversion happens once, explicitly.
 */

export const SQM_TO_SQFT = 10.7639;

export type ProFormaInput = {
  gfaSqm: number;
  efficiencyPct: number;
  saleValuePerSqft: number;
  annualRentPerSqft: number;
  capRatePct: number;
  constructionCostPerSqft: number;
  landCostHkd: number;
  professionalFeePct: number;
  contingencyPct: number;
  opexRatioPct: number;
};

export type ProFormaResult = {
  gfaSqft: number;
  nlaSqft: number;
  gdvHkd: number;
  annualNoiHkd: number;
  constructionHkd: number;
  professionalHkd: number;
  contingencyHkd: number;
  totalDevelopmentCostHkd: number;
  netProfitHkd: number;
  marginPct: number;
  yieldOnCostPct: number;
};

export type ProFormaPreset = Omit<ProFormaInput, "gfaSqm">;

export const PROFORMA_PRESETS: Record<string, ProFormaPreset> = {
  logistics: {
    efficiencyPct: 85,
    saleValuePerSqft: 6_500,
    annualRentPerSqft: 22 * 12,
    capRatePct: 4.5,
    constructionCostPerSqft: 4_200,
    landCostHkd: 80_000_000,
    professionalFeePct: 8,
    contingencyPct: 5,
    opexRatioPct: 15,
  },
  "i&t": {
    efficiencyPct: 85,
    saleValuePerSqft: 8_000,
    annualRentPerSqft: 28 * 12,
    capRatePct: 4,
    constructionCostPerSqft: 5_000,
    landCostHkd: 120_000_000,
    professionalFeePct: 8,
    contingencyPct: 5,
    opexRatioPct: 15,
  },
  residential: {
    efficiencyPct: 80,
    saleValuePerSqft: 12_000,
    annualRentPerSqft: 35 * 12,
    capRatePct: 3.5,
    constructionCostPerSqft: 6_500,
    landCostHkd: 250_000_000,
    professionalFeePct: 8,
    contingencyPct: 5,
    opexRatioPct: 20,
  },
  mixed: {
    efficiencyPct: 80,
    saleValuePerSqft: 14_000,
    annualRentPerSqft: 40 * 12,
    capRatePct: 3.5,
    constructionCostPerSqft: 7_000,
    landCostHkd: 300_000_000,
    professionalFeePct: 8,
    contingencyPct: 5,
    opexRatioPct: 18,
  },
};

export function presetFor(template: string): ProFormaPreset {
  return PROFORMA_PRESETS[template] ?? PROFORMA_PRESETS.mixed;
}

const round = (value: number) => Math.round(value);
const round1 = (value: number) => Math.round(value * 10) / 10;

export function computeProForma(input: ProFormaInput): ProFormaResult {
  const gfaSqft = input.gfaSqm * SQM_TO_SQFT;
  const nlaSqft = gfaSqft * (input.efficiencyPct / 100);
  const gdvHkd = nlaSqft * input.saleValuePerSqft;

  const annualNoiHkd =
    nlaSqft * input.annualRentPerSqft * (1 - input.opexRatioPct / 100);

  const constructionHkd = gfaSqft * input.constructionCostPerSqft;
  const professionalHkd =
    constructionHkd * (input.professionalFeePct / 100);
  const contingencyHkd = constructionHkd * (input.contingencyPct / 100);
  const totalDevelopmentCostHkd =
    constructionHkd + professionalHkd + contingencyHkd + input.landCostHkd;

  const netProfitHkd = gdvHkd - totalDevelopmentCostHkd;
  const marginPct = gdvHkd > 0 ? (netProfitHkd / gdvHkd) * 100 : 0;
  const yieldOnCostPct =
    totalDevelopmentCostHkd > 0
      ? (annualNoiHkd / totalDevelopmentCostHkd) * 100
      : 0;

  return {
    gfaSqft: round(gfaSqft),
    nlaSqft: round(nlaSqft),
    gdvHkd: round(gdvHkd),
    annualNoiHkd: round(annualNoiHkd),
    constructionHkd: round(constructionHkd),
    professionalHkd: round(professionalHkd),
    contingencyHkd: round(contingencyHkd),
    totalDevelopmentCostHkd: round(totalDevelopmentCostHkd),
    netProfitHkd: round(netProfitHkd),
    marginPct: round1(marginPct),
    yieldOnCostPct: round1(yieldOnCostPct),
  };
}

export function formatHkd(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) return `HK$${(value / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `HK$${(value / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `HK$${Math.round(value / 1_000)}k`;
  return `HK$${Math.round(value)}`;
}
