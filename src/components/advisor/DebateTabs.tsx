"use client";

import { useState } from "react";
import type { DebateResponse } from "@/lib/advisor-agents";

export type DebatePanelProps = {
  response: DebateResponse | null;
  loading: boolean;
  error: string | null;
  onRun: () => void;
};

const TABS = [
  { key: "economist", label: "Economy" },
  { key: "environmental", label: "Environment" },
  { key: "statutory", label: "Statutory" },
  { key: "consensus", label: "Consensus" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

const providerLabels: Record<DebateResponse["provider"], string> = {
  gemini: "Gemini",
  openai: "OpenAI-compatible",
  "local-heuristic": "Grounded fallback",
};

function Perspective({
  headline,
  assessment,
  points,
}: {
  headline: string;
  assessment: string;
  points: string[];
}) {
  return (
    <div>
      <p className="text-[11.5px] font-semibold tracking-[-0.005em] text-slate-100">
        {headline}
      </p>
      <p className="mt-1.5 text-[10.5px] leading-[1.6] text-slate-400">
        {assessment}
      </p>
      {points.length ? (
        <ul className="mt-2 space-y-1">
          {points.map((point, index) => (
            <li
              key={`${point}-${index}`}
              className="flex gap-2 text-[10px] leading-4 text-slate-500"
            >
              <span className="mt-[6px] size-1 shrink-0 rounded-full bg-teal-300/70" />
              {point}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export default function DebateTabs({
  response,
  loading,
  error,
  onRun,
}: DebatePanelProps) {
  const [active, setActive] = useState<TabKey>("economist");

  return (
    <section>
      <div className="flex items-center justify-between">
        <h3 className="label">Three-lens review</h3>
        {response ? (
          <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[9.5px] text-slate-400">
            {providerLabels[response.provider]}
          </span>
        ) : null}
      </div>

      {!response && !loading && !error ? (
        <div className="mt-2">
          <p className="text-[10.5px] leading-4 text-slate-500">
            Compare the economic, environmental and statutory readings of the
            same spatial data, plus a consensus verdict.
          </p>
          <button
            type="button"
            onClick={onRun}
            className="pressable mt-2 h-9 w-full rounded-[10px] bg-white/[0.08] text-[11px] font-medium text-slate-100 hover:bg-white/[0.12]"
          >
            Convene review panel
          </button>
        </div>
      ) : null}

      {loading ? (
        <div className="mt-2 animate-pulse space-y-2 rounded-[14px] bg-white/[0.03] p-3 motion-reduce:animate-none">
          <div className="h-3 w-2/3 rounded bg-white/[0.08]" />
          <div className="h-3 w-full rounded bg-white/[0.05]" />
          <div className="h-3 w-5/6 rounded bg-white/[0.05]" />
          <p className="text-[10px] text-slate-500">
            Convening economist, environmental and statutory reviewers...
          </p>
        </div>
      ) : null}

      {error ? (
        <div className="mt-2 rounded-[12px] bg-rose-400/[0.07] px-3 py-2.5">
          <p className="text-[10.5px] leading-4 text-rose-100/85">{error}</p>
          <button
            type="button"
            onClick={onRun}
            className="pressable mt-1.5 text-[10px] font-medium text-rose-200 hover:text-rose-100"
          >
            Retry review
          </button>
        </div>
      ) : null}

      {response ? (
        <>
          {response.notice ? (
            <p className="mt-2 rounded-[12px] bg-amber-300/[0.08] px-3 py-2 text-[10px] leading-[1.5] text-amber-100/90">
              {response.notice}
            </p>
          ) : null}

          <div
            className="mt-2 grid grid-cols-4 gap-0.5 rounded-[8px] bg-white/[0.055] p-0.5"
            role="tablist"
            aria-label="Review perspectives"
          >
            {TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active === tab.key}
                onClick={() => setActive(tab.key)}
                className={`pressable h-6 rounded-[6px] text-[9.5px] ${
                  active === tab.key
                    ? "bg-white/[0.12] text-white shadow-[0_1px_2px_rgba(0,0,0,0.35)]"
                    : "text-slate-500 hover:text-slate-300"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="mt-2.5">
            {active === "consensus" ? (
              <div className="hud-surface p-3">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-[11.5px] font-semibold tracking-[-0.005em] text-slate-100">
                    Consensus verdict
                  </p>
                  <span className="num shrink-0 rounded-full bg-teal-300/[0.14] px-2 py-0.5 text-[9.5px] font-semibold text-teal-200">
                    {Math.round(response.debate.consensus.fit_score)}
                  </span>
                </div>
                <p className="mt-1.5 text-[10.5px] leading-[1.6] text-slate-400">
                  {response.debate.consensus.verdict}
                </p>
                {response.debate.consensus.conditions.length ? (
                  <ul className="mt-2 space-y-1">
                    {response.debate.consensus.conditions.map(
                      (condition, index) => (
                        <li
                          key={`${condition}-${index}`}
                          className="flex gap-2 text-[10px] leading-4 text-slate-500"
                        >
                          <span className="mt-[6px] size-1 shrink-0 rounded-full bg-amber-300/70" />
                          {condition}
                        </li>
                      ),
                    )}
                  </ul>
                ) : null}
              </div>
            ) : (
              <Perspective {...response.debate[active]} />
            )}
          </div>

          <button
            type="button"
            onClick={onRun}
            className="pressable mt-2 text-[10px] text-slate-500 hover:text-slate-300"
          >
            Refresh review
          </button>
        </>
      ) : null}
    </section>
  );
}
