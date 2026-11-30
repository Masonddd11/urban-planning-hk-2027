"use client";

import type { CSSProperties } from "react";
import { ZONE_CATEGORIES, type ZoneCategoryKey } from "@/lib/zone-colors";

type Props = {
  zoneFilters: ZoneCategoryKey[];
  onToggleCategory: (key: ZoneCategoryKey) => void;
  onShowAll: () => void;
  opacity: number;
  onOpacityChange: (value: number) => void;
  showBuildings: boolean;
  onToggleBuildings: () => void;
};

export default function ZoneLegend({
  zoneFilters,
  onToggleCategory,
  onShowAll,
  opacity,
  onOpacityChange,
  showBuildings,
  onToggleBuildings,
}: Props) {
  const opacityPercent = ((opacity - 10) / 85) * 100;

  return (
    <div className="hud-material pointer-events-auto mb-5 w-full max-w-[336px] rounded-[18px] p-3">
      <div className="flex items-center justify-between px-1">
        <p className="label">Land use</p>
        <button
          type="button"
          onClick={onShowAll}
          className="pressable rounded-full px-1.5 py-0.5 text-[10px] text-slate-400 hover:text-teal-200"
        >
          Reset
        </button>
      </div>

      <div className="mt-1.5 grid grid-cols-2 gap-x-1 gap-y-px">
        {ZONE_CATEGORIES.map((category) => {
          const active = zoneFilters.includes(category.key);

          return (
            <button
              key={category.key}
              type="button"
              onClick={() => onToggleCategory(category.key)}
              aria-pressed={active}
              className={`pressable flex h-7 items-center gap-2 rounded-lg px-1.5 text-left text-[11px] tracking-[-0.005em] ${
                active
                  ? "text-slate-200"
                  : "text-slate-500 hover:bg-white/[0.035] hover:text-slate-400"
              }`}
            >
              <span
                className={`size-2 shrink-0 rounded-[2.5px] ring-1 ring-inset ring-white/20 transition-opacity ${
                  active ? "opacity-100" : "opacity-25"
                }`}
                style={{ backgroundColor: category.color }}
              />
              <span className="truncate">{category.label}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-2 border-t border-white/[0.06] pt-2">
        <div className="flex items-baseline justify-between px-1">
          <label
            htmlFor="overlay-opacity"
            className="text-[10px] text-slate-400"
          >
            Overlay opacity
          </label>
          <span className="num text-[10.5px] text-slate-200">{opacity}%</span>
        </div>
        <input
          id="overlay-opacity"
          type="range"
          min={10}
          max={95}
          step={5}
          value={opacity}
          onChange={(event) => onOpacityChange(Number(event.target.value))}
          className="hud-range mt-0.5"
          style={{ "--pct": `${opacityPercent}%` } as CSSProperties}
        />
      </div>

      <div className="flex h-8 items-center justify-between px-1">
        <span className="text-[10px] text-slate-400">3D buildings</span>
        <button
          type="button"
          role="switch"
          aria-checked={showBuildings}
          aria-label="Toggle 3D building massing"
          onClick={onToggleBuildings}
          className={`pressable relative h-[22px] w-[38px] shrink-0 rounded-full ${
            showBuildings ? "bg-teal-300/90" : "bg-white/[0.14]"
          }`}
        >
          <span
            className={`absolute top-[3px] size-4 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.45)] transition-transform duration-200 ${
              showBuildings ? "translate-x-[18px]" : "translate-x-[3px]"
            }`}
          />
        </button>
      </div>

      <p className="mt-1 px-1 text-[9.5px] leading-4 text-slate-500">
        OZP data retrieved 1 Dec 2026
      </p>
    </div>
  );
}
