"use client";

import { useState } from "react";
import { X } from "lucide-react";
import type { RankedSite } from "@/lib/scanner-query";
import { ZONE_CATEGORIES, type ZoneCategoryKey } from "@/lib/zone-colors";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";

type Props = {
  open: boolean;
  onClose: () => void;
  onResults: (sites: RankedSite[]) => void;
  onSelect: (zoneId: number) => void;
};

type Filters = {
  categories: ZoneCategoryKey[];
  minAreaHa: number;
  maxSlopeDeg: number;
  maxTransitM: number;
  excludeConservation: boolean;
};

const DEFAULT_FILTERS: Filters = {
  categories: ["industrial", "undetermined"],
  minAreaHa: 2,
  maxSlopeDeg: 12,
  maxTransitM: 1500,
  excludeConservation: true,
};

function ControlSlider({
  id,
  label,
  value,
  display,
  min,
  max,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  display: string;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between px-0.5">
        <label htmlFor={id} className="text-[10px] text-slate-400">
          {label}
        </label>
        <span className="num text-[10.5px] text-slate-200">{display}</span>
      </div>
      <Slider
        id={id}
        aria-label={label}
        min={min}
        max={max}
        step={1}
        value={[value]}
        onValueChange={([next]) => onChange(next)}
        className="mt-1.5 [&_[data-slot=slider-range]]:bg-teal-300 [&_[data-slot=slider-thumb]]:border-teal-200 [&_[data-slot=slider-track]]:bg-white/[0.12]"
      />
    </div>
  );
}

export default function SiteScannerPanel({
  open,
  onClose,
  onResults,
  onSelect,
}: Props) {
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [sites, setSites] = useState<RankedSite[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const toggleCategory = (key: ZoneCategoryKey) => {
    setFilters((current) => ({
      ...current,
      categories: current.categories.includes(key)
        ? current.categories.filter((item) => item !== key)
        : [...current.categories, key],
    }));
  };

  const run = async () => {
    if (!filters.categories.length || loading) return;

    setLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/v1/scanner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          zoneCategories: filters.categories,
          minAreaHa: filters.minAreaHa,
          maxSlopeDeg: filters.maxSlopeDeg,
          maxTransitM: filters.maxTransitM,
          excludeConservation: filters.excludeConservation,
        }),
      });
      const payload = (await response.json().catch(() => null)) as
        | { sites?: RankedSite[]; message?: string }
        | null;

      if (!response.ok) {
        throw new Error(payload?.message ?? `Scan failed (${response.status})`);
      }

      const result = payload?.sites ?? [];
      setSites(result);
      onResults(result);
    } catch (scanError) {
      setError(scanError instanceof Error ? scanError.message : "Scan failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="absolute inset-0 z-40 flex justify-center p-6 sm:items-center">
      <button
        type="button"
        aria-label="Close site scanner"
        onClick={onClose}
        className="absolute inset-0 bg-black/45 backdrop-blur-[2px]"
      />

      <Card className="hud-material relative flex max-h-[88vh] w-full max-w-[460px] flex-col gap-0 overflow-hidden rounded-[20px] ring-0 [--card-spacing:0px]">
        <div className="flex items-start justify-between gap-3 px-4 pb-3 pt-3.5">
          <div>
            <p className="label">Site opportunity scanner</p>
            <h2 className="mt-1.5 text-[15px] font-semibold tracking-[-0.015em] text-white">
              Find candidate parcels
            </h2>
            <p className="mt-1 text-[10.5px] text-slate-400">
              Screens all 749 seeded OZP zones in PostGIS.
            </p>
          </div>
          <Button
            type="button"
            variant="hud-ghost"
            size="icon-sm"
            onClick={onClose}
            className="-mr-1 shrink-0 rounded-full"
            aria-label="Close site scanner"
          >
            <X className="size-3" />
          </Button>
        </div>

        <div className="scroll-fade flex-1 space-y-4 overflow-y-auto px-4 pb-5">
          <section>
            <p className="label text-[9px]">Zone categories</p>
            <div className="mt-1.5 grid grid-cols-2 gap-1">
              {ZONE_CATEGORIES.map((category) => {
                const active = filters.categories.includes(category.key);
                return (
                  <Button
                    key={category.key}
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => toggleCategory(category.key)}
                    aria-pressed={active}
                    className={`flex h-7 items-center justify-start gap-2 rounded-[8px] px-2 text-left text-[10.5px] ${
                      active
                        ? "bg-white/[0.08] text-slate-200 hover:bg-white/[0.08]"
                        : "text-slate-500 hover:bg-white/[0.04] hover:text-slate-400"
                    }`}
                  >
                    <span
                      className={`size-2 shrink-0 rounded-[2.5px] ring-1 ring-inset ring-white/20 ${
                        active ? "opacity-100" : "opacity-25"
                      }`}
                      style={{ backgroundColor: category.color }}
                    />
                    <span className="truncate">{category.label}</span>
                  </Button>
                );
              })}
            </div>
          </section>

          <section className="space-y-2">
            <ControlSlider
              id="scanner-area"
              label="Minimum area"
              value={filters.minAreaHa}
              display={`${filters.minAreaHa} ha`}
              min={0}
              max={50}
              onChange={(value) =>
                setFilters((current) => ({ ...current, minAreaHa: value }))
              }
            />
            <ControlSlider
              id="scanner-slope"
              label="Maximum average slope"
              value={filters.maxSlopeDeg}
              display={`${filters.maxSlopeDeg}°`}
              min={0}
              max={30}
              onChange={(value) =>
                setFilters((current) => ({ ...current, maxSlopeDeg: value }))
              }
            />
            <ControlSlider
              id="scanner-transit"
              label="Maximum distance to bus stop"
              value={filters.maxTransitM}
              display={`${filters.maxTransitM} m`}
              min={100}
              max={3000}
              onChange={(value) =>
                setFilters((current) => ({ ...current, maxTransitM: value }))
              }
            />
          </section>

          <div className="flex h-8 items-center justify-between">
            <label
              htmlFor="exclude-conservation"
              className="text-[10px] text-slate-400"
            >
              Exclude sites near CA/CPA
            </label>
            <Switch
              id="exclude-conservation"
              checked={filters.excludeConservation}
              onCheckedChange={(checked) =>
                setFilters((current) => ({
                  ...current,
                  excludeConservation: checked,
                }))
              }
              aria-label="Exclude sites near conservation areas"
              className="data-checked:bg-teal-300 data-unchecked:bg-white/[0.14] [&_[data-slot=switch-thumb]]:bg-white"
            />
          </div>

          <Button
            type="button"
            variant="hud-primary"
            size="lg"
            onClick={() => void run()}
            disabled={loading || !filters.categories.length}
            className="h-9 w-full rounded-[10px] text-[11px] font-semibold disabled:cursor-wait disabled:opacity-60"
          >
            {loading ? "Screening..." : "Scan sites"}
          </Button>

          {error ? (
            <p className="rounded-[12px] bg-rose-400/[0.07] px-3 py-2 text-[10.5px] leading-4 text-rose-100/85">
              {error}
            </p>
          ) : null}

          {sites ? (
            <section>
              <div className="flex items-baseline justify-between">
                <p className="label text-[9px]">Top candidates</p>
                <Badge
                  variant="secondary"
                  className="h-5 px-1.5 text-[9.5px] font-normal text-slate-500"
                >
                  {sites.length}
                </Badge>
              </div>
              {sites.length ? (
                <ol className="mt-1.5 space-y-1">
                  {sites.map((site, index) => (
                    <li key={site.parcelId}>
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => {
                          onSelect(site.parcelId);
                          onClose();
                        }}
                        className="flex h-auto w-full items-center justify-start gap-2.5 whitespace-normal rounded-[10px] bg-white/[0.035] px-2.5 py-2 text-left hover:bg-white/[0.06]"
                      >
                        <span className="num grid size-6 shrink-0 place-items-center rounded-full bg-teal-300/[0.14] text-[9.5px] font-semibold text-teal-200">
                          {index + 1}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[10.5px] font-medium text-slate-200">
                            {site.planNo}
                            <span className="px-1.5 text-slate-600">·</span>
                            {site.zoneCode}
                          </span>
                          <span className="mt-0.5 block truncate text-[9.5px] text-slate-500">
                            {site.areaHa.toFixed(1)} ha ·{" "}
                            {site.avgSlopeDeg.toFixed(1)}° ·{" "}
                            {site.nearestTransitM === null
                              ? "no stop"
                              : `${Math.round(site.nearestTransitM)} m`}
                          </span>
                        </span>
                        <span className="num shrink-0 text-[10px] font-semibold text-slate-300">
                          {site.suitabilityScore.toFixed(1)}
                        </span>
                      </Button>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mt-2 text-[10px] text-slate-500">
                  No parcels match these filters. Widen the area, slope or
                  transit thresholds.
                </p>
              )}
              <p className="mt-2 text-[9px] leading-4 text-slate-500">
                Suitability = 35% area, 30% slope, 35% transit access. A
                screening score, not a planning merit score.
              </p>
            </section>
          ) : null}
        </div>
      </Card>
    </div>
  );
}
