"use client";

import { useState } from "react";
import {
  computeProForma,
  formatHkd,
  presetFor,
  type ProFormaPreset,
} from "@/lib/proforma";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

type Props = {
  gfaSqm: number;
  template: string;
};

function Field({
  id,
  label,
  value,
  suffix,
  step,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  suffix: string;
  step: number;
  onChange: (value: number) => void;
}) {
  return (
    <label htmlFor={id} className="block">
      <span className="text-[9.5px] text-slate-400">{label}</span>
      <span className="relative mt-1 block">
        <Input
          id={id}
          type="number"
          min={0}
          step={step}
          value={value}
          onChange={(event) => onChange(Number(event.target.value))}
          className="num h-8 rounded-[8px] border-0 bg-white/[0.05] pr-14 text-[11px] text-slate-100 focus-visible:ring-1 focus-visible:ring-teal-300/40 dark:bg-white/[0.05]"
        />
        <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[9px] text-slate-500">
          {suffix}
        </span>
      </span>
    </label>
  );
}

export default function ProFormaPanel({ gfaSqm, template }: Props) {
  const [assumptions, setAssumptions] = useState<ProFormaPreset>(() =>
    presetFor(template),
  );

  const update = (patch: Partial<ProFormaPreset>) =>
    setAssumptions((current) => ({ ...current, ...patch }));

  const result = computeProForma({ ...assumptions, gfaSqm });

  return (
    <section>
      <div className="flex items-baseline justify-between">
        <h3 className="label">Pro-forma</h3>
        <span className="text-[9px] text-slate-500">Illustrative</span>
      </div>

      <Card className="hud-surface mt-2 gap-0 rounded-[14px] p-3 ring-0 [--card-spacing:0px]">
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <Field
              id="pf-value"
              label="Sale value"
              value={assumptions.saleValuePerSqft}
              suffix="HK$/ft²"
              step={500}
              onChange={(value) => update({ saleValuePerSqft: value })}
            />
            <Field
              id="pf-cost"
              label="Construction"
              value={assumptions.constructionCostPerSqft}
              suffix="HK$/ft²"
              step={250}
              onChange={(value) => update({ constructionCostPerSqft: value })}
            />
            <Field
              id="pf-rent"
              label="Monthly rent"
              value={Math.round(assumptions.annualRentPerSqft / 12)}
              suffix="HK$/ft²"
              step={1}
              onChange={(value) => update({ annualRentPerSqft: value * 12 })}
            />
            <Field
              id="pf-land"
              label="Land / premium"
              value={Math.round(assumptions.landCostHkd / 1_000_000)}
              suffix="HK$M"
              step={10}
              onChange={(value) => update({ landCostHkd: value * 1_000_000 })}
            />
          </div>

          <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 border-t border-white/[0.06] pt-2">
            <div>
              <p className="label text-[9px]">GDV</p>
              <p className="num mt-0.5 text-[13px] font-semibold text-white">
                {formatHkd(result.gdvHkd)}
              </p>
            </div>
            <div>
              <p className="label text-[9px]">Total cost</p>
              <p className="num mt-0.5 text-[13px] font-semibold text-white">
                {formatHkd(result.totalDevelopmentCostHkd)}
              </p>
            </div>
            <div>
              <p className="label text-[9px]">Margin</p>
              <p
                className={`num mt-0.5 text-[13px] font-semibold ${
                  result.marginPct >= 0 ? "text-emerald-300" : "text-rose-300"
                }`}
              >
                {result.marginPct.toFixed(1)}%
              </p>
            </div>
            <div>
              <p className="label text-[9px]">Yield on cost</p>
              <p className="num mt-0.5 text-[13px] font-semibold text-white">
                {result.yieldOnCostPct.toFixed(1)}%
              </p>
            </div>
          </div>

          <p className="text-[9px] leading-4 text-slate-500">
            GFA {Math.round(result.gfaSqft).toLocaleString()} ft² · NLA{" "}
            {Math.round(result.nlaSqft).toLocaleString()} ft² at{" "}
            {assumptions.efficiencyPct}% efficiency. Fees{" "}
            {assumptions.professionalFeePct}%, contingency{" "}
            {assumptions.contingencyPct}%. All inputs are user assumptions, not a
            market appraisal or valuation.
          </p>
        </div>
      </Card>
    </section>
  );
}
