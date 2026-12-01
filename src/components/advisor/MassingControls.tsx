"use client";

import {
  MAX_COVERAGE_PCT,
  MAX_STOREYS,
  MIN_COVERAGE_PCT,
  MIN_STOREYS,
  MASSING_TEMPLATES,
  formatArea,
  type MassingMetrics,
  type MassingTemplateKey,
} from "@/lib/planning-math";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";

export type MassingSandboxProps = {
  metrics: MassingMetrics;
  template: MassingTemplateKey;
  onTemplateChange: (template: MassingTemplateKey) => void;
  storeys: number;
  onStoreysChange: (storeys: number) => void;
  coverage: number;
  onCoverageChange: (coverage: number) => void;
  visible: boolean;
  onVisibleChange: (visible: boolean) => void;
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
        <span className="num text-[11px] font-medium text-slate-200">
          {display}
        </span>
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

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="label text-[9px]">{label}</p>
      <p className="num mt-0.5 text-[14px] font-semibold text-white">{value}</p>
    </div>
  );
}

export default function MassingControls({
  metrics,
  template,
  onTemplateChange,
  storeys,
  onStoreysChange,
  coverage,
  onCoverageChange,
  visible,
  onVisibleChange,
}: MassingSandboxProps) {
  const definition = MASSING_TEMPLATES[template];

  return (
    <section>
      <div className="flex items-center justify-between">
        <h3 className="label">Massing sandbox</h3>
        <div className="flex items-center gap-2">
          <label
            htmlFor="massing-visible"
            className="text-[10px] text-slate-500"
          >
            Show in 3D
          </label>
          <Switch
            id="massing-visible"
            checked={visible}
            onCheckedChange={onVisibleChange}
            aria-label="Show massing in 3D"
            className="data-checked:bg-teal-300 data-unchecked:bg-white/[0.14] [&_[data-slot=switch-thumb]]:bg-white"
          />
        </div>
      </div>

      <Card className="hud-surface mt-2 gap-0 rounded-[14px] p-3 ring-0 [--card-spacing:0px]">
        <div
          className="grid grid-cols-2 gap-0.5"
          role="group"
          aria-label="Massing use template"
        >
          {(Object.keys(MASSING_TEMPLATES) as MassingTemplateKey[]).map(
            (key) => {
              const active = key === template;
              return (
                <Button
                  key={key}
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onTemplateChange(key)}
                  aria-pressed={active}
                  className={cn(
                    "h-7 rounded-[7px] px-2 text-[10.5px]",
                    active
                      ? "bg-white/[0.12] text-white shadow-[0_1px_2px_rgba(0,0,0,0.3)] hover:bg-white/[0.12] hover:text-white"
                      : "text-slate-400 hover:bg-white/[0.05] hover:text-slate-200",
                  )}
                >
                  {MASSING_TEMPLATES[key].label}
                </Button>
              );
            },
          )}
        </div>

        <p className="mt-2 px-0.5 text-[9.5px] leading-4 text-slate-500">
          {definition.description} Benchmark plot ratio{" "}
          <span className="num text-slate-400">
            {definition.benchmarkPlotRatio.toFixed(1)}
          </span>
          .
        </p>

        <div className="mt-2.5 space-y-2">
          <ControlSlider
            id="massing-storeys"
            label="Storeys"
            value={storeys}
            display={`${storeys}`}
            min={MIN_STOREYS}
            max={MAX_STOREYS}
            onChange={onStoreysChange}
          />
          <ControlSlider
            id="massing-coverage"
            label="Site coverage"
            value={coverage}
            display={`${coverage}%`}
            min={MIN_COVERAGE_PCT}
            max={MAX_COVERAGE_PCT}
            onChange={onCoverageChange}
          />
        </div>

        <div className="mt-2.5 grid grid-cols-3 gap-2 border-t border-white/[0.06] pt-2.5">
          <Stat label="GFA" value={formatArea(metrics.gfaSqm)} />
          <Stat label="Plot ratio" value={metrics.plotRatio.toFixed(2)} />
          <Stat label="Height" value={`${Math.round(metrics.heightM)} m`} />
        </div>

        <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[10px] text-slate-400">
          {metrics.jobs !== null ? (
            <span>
              <span className="num font-medium text-slate-200">
                {metrics.jobs.toLocaleString()}
              </span>{" "}
              jobs
            </span>
          ) : null}
          {metrics.flats !== null ? (
            <span>
              <span className="num font-medium text-slate-200">
                {metrics.flats.toLocaleString()}
              </span>{" "}
              flats
            </span>
          ) : null}
          <span className="text-slate-600">
            {Math.round(metrics.footprintSqm).toLocaleString()} m² footprint
          </span>
        </div>

        {metrics.exceedsBenchmark ? (
          <p className="mt-2 flex gap-2 text-[9.5px] leading-4 text-amber-200/85">
            <span className="mt-[6px] size-1 shrink-0 rounded-full bg-amber-300/80" />
            Above the indicative benchmark for this template. Confirm plot ratio
            and height restrictions in the plan and lease.
          </p>
        ) : null}

        <p className="mt-2 text-[9px] leading-4 text-slate-500">
          Indicative arithmetic only. Not a statutory plot ratio, height control
          or development permission.
        </p>
      </Card>
    </section>
  );
}
