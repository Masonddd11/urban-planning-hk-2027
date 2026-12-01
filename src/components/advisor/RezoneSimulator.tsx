"use client";

import { ZONE_CATEGORIES, type ZoneCategoryKey } from "@/lib/zone-colors";
import type { RezoneResponse } from "@/lib/api-types";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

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
    <Card className="hud-surface gap-0 rounded-[14px] p-3 ring-0 [--card-spacing:0px]">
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
    </Card>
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
        <Select
          value={proposedCategory ?? currentCategory}
          onValueChange={(value) =>
            onProposedCategoryChange(value as ZoneCategoryKey)
          }
        >
          <SelectTrigger
            className="h-9 min-w-0 flex-1 rounded-[10px] border-0 bg-white/[0.05] px-3 text-[11px] text-slate-200 hover:bg-white/[0.07] dark:bg-white/[0.05]"
            aria-label="Proposed zoning category"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="border-white/10 bg-slate-950/95 text-slate-200">
            {ZONE_CATEGORIES.map((category) => (
              <SelectItem
                key={category.key}
                value={category.key}
                className="text-[11px] focus:bg-white/[0.08] focus:text-white"
              >
                {category.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          type="button"
          variant="hud"
          size="lg"
          onClick={onSimulate}
          disabled={isSimulating}
          className="h-9 shrink-0 rounded-[10px] px-3 text-[11px] font-medium disabled:cursor-wait disabled:opacity-60"
        >
          {isSimulating ? "Calculating..." : "Simulate"}
        </Button>
      </div>

      {result ? (
        <>
          <div className="grid gap-2">
            <DeltaTable title="1 km mix" rows={result.deltas.oneKm} />
            <DeltaTable title="2 km mix" rows={result.deltas.twoKm} />
          </div>

          <div className="flex gap-2">
            <Button
              type="button"
              variant="hud"
              size="lg"
              onClick={onSave}
              disabled={isSaving}
              className="h-9 flex-1 rounded-[10px] px-3 text-[11px] font-medium disabled:opacity-60"
            >
              {isSaving ? "Saving..." : "Save scenario"}
            </Button>
            <Button
              type="button"
              variant="hud-ghost"
              size="lg"
              onClick={onReset}
              className="h-9 rounded-[10px] px-3 text-[11px]"
            >
              Reset
            </Button>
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
