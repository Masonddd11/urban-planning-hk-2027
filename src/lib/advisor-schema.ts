import { z } from "zod";

export const STATUTORY_PATHWAYS = [
  "Column 1 Permitted",
  "Section 16 Permission",
  "Section 12A Rezoning",
  "Not loaded",
] as const;

export const advisorSchema = z.object({
  district_balance_assessment: z.string().min(1),
  recommended_uses: z
    .array(
      z.object({
        use_name: z.string().min(1),
        fit_score: z.number().min(0).max(100),
        rationale: z.string().min(1),
        statutory_pathway: z.enum(STATUTORY_PATHWAYS),
        key_risks: z.array(z.string().min(1)).min(1),
      }),
    )
    .min(1)
    .max(3),
  environmental_and_buffer_flags: z.array(z.string()),
});

export type AdvisorResult = z.infer<typeof advisorSchema>;

export type AdvisorResponse = {
  provider: "gemini" | "openai" | "local-heuristic";
  model: string | null;
  advisor: AdvisorResult;
  notice?: string;
};
