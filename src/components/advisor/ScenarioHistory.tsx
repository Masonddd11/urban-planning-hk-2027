"use client";

import { useEffect, useState } from "react";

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
    <details className="group hud-surface px-3">
      <summary className="flex cursor-pointer list-none items-center justify-between py-2.5">
        <span className="text-[10.5px] font-medium text-slate-300">
          Saved scenarios
        </span>
        <span className="flex items-center gap-2 text-slate-500">
          <span className="num text-[9.5px]">{scenarios.length}</span>
          <svg
            width="10"
            height="10"
            viewBox="0 0 10 10"
            fill="none"
            aria-hidden="true"
            className="transition-transform duration-200 group-open:rotate-180"
          >
            <path
              d="M2.5 4 5 6.5 7.5 4"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      </summary>
      <div className="pb-2.5">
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
            No saved scenarios yet. Run the advisor and save a scenario from the
            what-if panel.
          </p>
        )}
      </div>
    </details>
  );
}
