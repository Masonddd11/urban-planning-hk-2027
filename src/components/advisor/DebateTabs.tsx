"use client";

import { useState } from "react";
import type { DebateResponse } from "@/lib/advisor-agents";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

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
          <Badge
            variant="secondary"
            className="h-5 px-2 text-[9.5px] font-normal text-slate-400"
          >
            {providerLabels[response.provider]}
          </Badge>
        ) : null}
      </div>

      {!response && !loading && !error ? (
        <div className="mt-2">
          <p className="text-[10.5px] leading-4 text-slate-500">
            Compare the economic, environmental and statutory readings of the
            same spatial data, plus a consensus verdict.
          </p>
          <Button
            type="button"
            variant="hud"
            size="lg"
            onClick={onRun}
            className="mt-2 h-9 w-full rounded-[10px] text-[11px] font-medium"
          >
            Convene review panel
          </Button>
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
          <Button
            type="button"
            variant="hud-ghost"
            size="xs"
            onClick={onRun}
            className="mt-1.5 h-5 px-0 text-[10px] font-medium text-rose-200 hover:text-rose-100"
          >
            Retry review
          </Button>
        </div>
      ) : null}

      {response ? (
        <>
          {response.notice ? (
            <p className="mt-2 rounded-[12px] bg-amber-300/[0.08] px-3 py-2 text-[10px] leading-[1.5] text-amber-100/90">
              {response.notice}
            </p>
          ) : null}

          <Tabs
            value={active}
            onValueChange={(value) => setActive(value as TabKey)}
            className="mt-2 gap-2"
          >
            <TabsList className="grid h-7 w-full grid-cols-4 rounded-[8px] bg-white/[0.055] p-0.5">
              {TABS.map((tab) => (
                <TabsTrigger
                  key={tab.key}
                  value={tab.key}
                  className="h-5 rounded-[6px] px-1 text-[9.5px] data-active:bg-white/[0.12] data-active:text-white"
                >
                  {tab.label}
                </TabsTrigger>
              ))}
            </TabsList>

            <TabsContent value="consensus">
              <Card className="hud-surface gap-0 rounded-[14px] p-3 ring-0 [--card-spacing:0px]">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-[11.5px] font-semibold tracking-[-0.005em] text-slate-100">
                    Consensus verdict
                  </p>
                  <Badge
                    variant="outline"
                    className="h-5 border-0 bg-teal-300/[0.14] px-2 text-[9.5px] font-semibold text-teal-200"
                  >
                    {Math.round(response.debate.consensus.fit_score)}
                  </Badge>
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
              </Card>
            </TabsContent>

            {TABS.filter((tab) => tab.key !== "consensus").map((tab) => (
              <TabsContent key={tab.key} value={tab.key}>
                <Perspective
                  {...response.debate[
                    tab.key as "economist" | "environmental" | "statutory"
                  ]}
                />
              </TabsContent>
            ))}
          </Tabs>

          <Button
            type="button"
            variant="hud-ghost"
            size="xs"
            onClick={onRun}
            className="mt-2 h-5 px-0 text-[10px]"
          >
            Refresh review
          </Button>
        </>
      ) : null}
    </section>
  );
}
