"use client";

import { ZONE_CATEGORIES, type ZoneCategoryKey } from "@/lib/zone-colors";
import type { RezoneResponse } from "@/lib/api-types";

type Props = {
  currentCategory: ZoneCategoryKey;
  proposedCategory: ZoneCategoryKey | null;
  onProposedCategoryChange: (category: ZoneCategoryKey) => void;
  onSimulate: () => void;
  isSimulating: boolean;
  result: RezoneResponse | null;
  onReset: () => void;
  onSave: () => void;
  isSaving: boolean;
  saveMessage: string | null;
};

function DeltaTable({
  title,
  rows,
}: {
  title: string;
  rows: RezoneResponse["deltas"]["oneKm"];
}) {
  const top = [...rows]
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
    .slice(0, 4);

  return (
    <div className="hud-surface p-3">
      <p className="label text-[9px]">{title}</p>
      <div className="mt-2 space-y-2">
        {top.map((row) => (
          <div key={row.category}>
            <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
              <span className="flex min-w-0 items-center gap-1.5">
                <span
                  className="size-1.5 shrink-0 rounded-[2px]"
                  style={{ backgroundColor: row.color }}
                />
                <span className="truncate">{row.label}</span>
              </span>
              <span className="num shrink-0 text-slate-300">
                {row.before.toFixed(1)}% → {row.after.toFixed(1)}%
                <span
                  className={
                    row.delta >= 0
                      ? "ml-1 text-emerald-300"
                      : "ml-1 text-rose-300"
                  }
                >
                  {row.delta >= 0 ? "+" : ""}
                  {row.delta.toFixed(1)}
                </span>
              </span>
            </div>
            <div className="mt-1 h-[3px] overflow-hidden rounded-full bg-white/[0.06]">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${Math.max(2, Math.min(100, row.after))}%`,
                  backgroundColor: row.color,
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function RezoneSimulator({
  currentCategory,
  proposedCategory,
  onProposedCategoryChange,
  onSimulate,
  isSimulating,
  result,
  onReset,
  onSave,
  isSaving,
  saveMessage,
}: Props) {
  return (
    <div className="space-y-3">
      <h3 className="label">What-if rezoning</h3>

      <p className="text-[10.5px] leading-[1.5] text-slate-500">
        Preview a new category for this parcel and recalculate the 1 km / 2 km
        land-use mix. A hypothetical visualization, not an approval.
      </p>

      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <select
            value={proposedCategory ?? currentCategory}
            onChange={(event) =>
              onProposedCategoryChange(event.target.value as ZoneCategoryKey)
            }
            className="h-9 w-full appearance-none rounded-[10px] bg-white/[0.05] pl-3 pr-8 text-[11px] text-slate-200 outline-none hover:bg-white/[0.07]"
            aria-label="Proposed zoning category"
          >
            {ZONE_CATEGORIES.map((category) => (
              <option key={category.key} value={category.key}>
                {category.label}
              </option>
            ))}
          </select>
          <svg
            width="10"
            height="10"
            viewBox="0 0 10 10"
            fill="none"
            aria-hidden="true"
            className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500"
          >
            <path
              d="M2.5 4 5 6.5 7.5 4"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
        <button
          type="button"
          onClick={onSimulate}
          disabled={isSimulating}
          className="pressable h-9 shrink-0 rounded-[10px] bg-white/[0.08] px-3 text-[11px] font-medium text-slate-100 hover:bg-white/[0.12] disabled:cursor-wait disabled:opacity-60"
        >
          {isSimulating ? "Calculating..." : "Simulate"}
        </button>
      </div>

      {result ? (
        <>
          <div className="grid gap-2">
            <DeltaTable title="1 km mix" rows={result.deltas.oneKm} />
            <DeltaTable title="2 km mix" rows={result.deltas.twoKm} />
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={onSave}
              disabled={isSaving}
              className="pressable h-9 flex-1 rounded-[10px] bg-white/[0.08] px-3 text-[11px] font-medium text-slate-100 hover:bg-white/[0.12] disabled:opacity-60"
            >
              {isSaving ? "Saving..." : "Save scenario"}
            </button>
            <button
              type="button"
              onClick={onReset}
              className="pressable h-9 rounded-[10px] px-3 text-[11px] text-slate-400 hover:bg-white/[0.05] hover:text-slate-200"
            >
              Reset
            </button>
          </div>

          {saveMessage ? (
            <p
              className={
                saveMessage.startsWith("Scenario saved")
                  ? "text-[10px] text-emerald-300/90"
                  : "text-[10px] text-rose-200/90"
              }
            >
              {saveMessage}
            </p>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
