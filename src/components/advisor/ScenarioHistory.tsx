"use client";

import { useEffect, useState } from "react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";

type Scenario = {
  id: string;
  planNo: string | null;
  zoneCode: string | null;
  userQuery: string;
  createdAt: string | null;
};

export default function ScenarioHistory({
  refreshKey = 0,
}: {
  refreshKey?: number;
}) {
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    fetch("/api/v1/scenarios", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Could not load scenarios.");
        const payload = (await response.json()) as { scenarios?: Scenario[] };
        if (!controller.signal.aborted) {
          setScenarios(payload.scenarios ?? []);
          setError(null);
        }
      })
      .catch((fetchError: unknown) => {
        if (controller.signal.aborted) return;
        setError(
          fetchError instanceof Error
            ? fetchError.message
            : "Could not load scenarios.",
        );
      });

    return () => controller.abort();
  }, [refreshKey]);

  return (
    <Accordion
      type="single"
      collapsible
      className="hud-surface px-3"
    >
      <AccordionItem value="saved-scenarios" className="border-0">
        <AccordionTrigger className="py-2.5 text-[10.5px] font-medium text-slate-300 hover:no-underline">
          <span className="flex w-full items-center justify-between gap-2 pr-2">
            <span>Saved scenarios</span>
            <Badge
              variant="secondary"
              className="h-5 px-1.5 text-[9.5px] font-normal text-slate-500"
            >
              {scenarios.length}
            </Badge>
          </span>
        </AccordionTrigger>
        <AccordionContent className="pb-2.5 pt-0">
          {error ? (
            <p className="text-[10px] text-rose-200/80">{error}</p>
          ) : scenarios.length ? (
            <ul className="space-y-1.5">
              {scenarios.slice(0, 5).map((scenario) => (
                <li
                  key={scenario.id}
                  className="rounded-[10px] bg-white/[0.03] px-2.5 py-2"
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] text-slate-300">
                    <span className="truncate">
                      {scenario.planNo ?? "—"}
                      <span className="px-1.5 text-slate-600">·</span>
                      {scenario.zoneCode ?? "—"}
                    </span>
                    <span className="num shrink-0 text-slate-500">
                      {scenario.createdAt
                        ? new Date(scenario.createdAt).toLocaleDateString()
                        : ""}
                    </span>
                  </div>
                  {scenario.userQuery ? (
                    <p className="mt-1 line-clamp-2 text-[10px] leading-4 text-slate-500">
                      {scenario.userQuery}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[10px] leading-4 text-slate-500">
              No saved scenarios yet. Run the advisor and save a scenario from
              the what-if panel.
            </p>
          )}
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}
