"use client";

import type { AdvisorResponse } from "@/lib/advisor-schema";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

const providerLabels: Record<AdvisorResponse["provider"], string> = {
  gemini: "Gemini",
  openai: "OpenAI-compatible",
  "local-heuristic": "Grounded fallback",
};

function fitClass(score: number) {
  if (score >= 75) return "bg-emerald-300/[0.14] text-emerald-200";
  if (score >= 60) return "bg-amber-300/[0.14] text-amber-200";
  return "bg-white/[0.07] text-slate-300";
}

function pathwayClass(pathway: string) {
  if (pathway === "Column 1 Permitted") {
    return "bg-emerald-300/[0.14] text-emerald-200";
  }
  if (pathway === "Section 16 Permission") {
    return "bg-amber-300/[0.14] text-amber-200";
  }
  if (pathway === "Section 12A Rezoning") {
    return "bg-rose-300/[0.12] text-rose-200";
  }
  return "bg-white/[0.07] text-slate-300";
}

export default function PlanningAdvisorPanel({
  advisor,
}: {
  advisor: AdvisorResponse;
}) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="label">AI planning advisor</h3>
        <Badge
          variant="secondary"
          className="h-5 rounded-full px-2 text-[9.5px] font-normal text-slate-400"
        >
          {providerLabels[advisor.provider]}
        </Badge>
      </div>

      {advisor.notice ? (
        <p className="rounded-[12px] bg-amber-300/[0.08] px-3 py-2 text-[10.5px] leading-[1.5] text-amber-100/90">
          {advisor.notice}
        </p>
      ) : null}

      <div>
        <p className="label text-[9px]">District balance</p>
        <p className="mt-1.5 text-[11.5px] leading-[1.6] text-slate-300">
          {advisor.advisor.district_balance_assessment}
        </p>
      </div>

      <div className="space-y-2">
        {advisor.advisor.recommended_uses.map((use, index) => (
          <Card
            key={`${use.use_name}-${index}`}
            className="hud-surface gap-0 rounded-[14px] p-3 ring-0 [--card-spacing:0px]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11.5px] font-semibold tracking-[-0.005em] text-slate-100">
                  {use.use_name}
                </p>
                <p className="mt-0.5 text-[9.5px] text-slate-500">
                  Candidate land use
                </p>
              </div>
              <Badge
                variant="outline"
                className={`h-5 border-0 px-2 text-[9.5px] font-semibold ${fitClass(
                  use.fit_score,
                )}`}
              >
                {Math.round(use.fit_score)}
              </Badge>
            </div>

            <p className="mt-2 text-[10.5px] leading-[1.55] text-slate-400">
              {use.rationale}
            </p>

            <div className="mt-2 flex flex-wrap gap-1.5">
              <Badge
                variant="outline"
                className={`h-5 border-0 px-2 text-[9.5px] ${pathwayClass(
                  use.statutory_pathway,
                )}`}
              >
                {use.statutory_pathway}
              </Badge>
            </div>

            {use.key_risks.length ? (
              <ul className="mt-2 space-y-1">
                {use.key_risks.map((risk, riskIndex) => (
                  <li
                    key={`${risk}-${riskIndex}`}
                    className="flex gap-2 text-[10px] leading-4 text-slate-500"
                  >
                    <span className="mt-[6px] size-1 shrink-0 rounded-full bg-amber-300/70" />
                    {risk}
                  </li>
                ))}
              </ul>
            ) : null}
          </Card>
        ))}
      </div>

      {advisor.advisor.environmental_and_buffer_flags.length ? (
        <div>
          <p className="label text-[9px]">Environmental / buffer flags</p>
          <ul className="mt-1.5 space-y-1">
            {advisor.advisor.environmental_and_buffer_flags.map((flag, index) => (
              <li
                key={`${flag}-${index}`}
                className="flex gap-2 text-[10px] leading-4 text-amber-100/80"
              >
                <span className="mt-[6px] size-1 shrink-0 rounded-full bg-amber-300/75" />
                {flag}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
