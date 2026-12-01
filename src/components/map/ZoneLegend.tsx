"use client";

import { ZONE_CATEGORIES, type ZoneCategoryKey } from "@/lib/zone-colors";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";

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
  return (
    <Card className="hud-material pointer-events-auto mb-5 w-full max-w-[336px] gap-0 rounded-[18px] ring-0 [--card-spacing:0px]">
      <div className="p-3">
        <div className="flex items-center justify-between px-1">
          <p className="label">Land use</p>
          <Button
            type="button"
            variant="hud-ghost"
            size="xs"
            onClick={onShowAll}
            className="h-5 px-1.5 text-[10px] text-slate-400 hover:text-teal-200"
          >
            Reset
          </Button>
        </div>

        <div className="mt-1.5 grid grid-cols-2 gap-x-1 gap-y-px">
          {ZONE_CATEGORIES.map((category) => {
            const active = zoneFilters.includes(category.key);

            return (
              <Button
                key={category.key}
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onToggleCategory(category.key)}
                aria-pressed={active}
                className={cn(
                  "flex h-7 items-center justify-start gap-2 rounded-lg px-1.5 text-left text-[11px] tracking-[-0.005em]",
                  active
                    ? "text-slate-200 hover:bg-white/[0.035]"
                    : "text-slate-500 hover:bg-white/[0.035] hover:text-slate-400",
                )}
              >
                <span
                  className={cn(
                    "size-2 shrink-0 rounded-[2.5px] ring-1 ring-inset ring-white/20 transition-opacity",
                    active ? "opacity-100" : "opacity-25",
                  )}
                  style={{ backgroundColor: category.color }}
                />
                <span className="truncate">{category.label}</span>
              </Button>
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
          <Slider
            id="overlay-opacity"
            aria-label="Zoning overlay opacity"
            min={10}
            max={95}
            step={5}
            value={[opacity]}
            onValueChange={([value]) => onOpacityChange(value)}
            className="mt-1.5 [&_[data-slot=slider-range]]:bg-teal-300 [&_[data-slot=slider-thumb]]:border-teal-200 [&_[data-slot=slider-track]]:bg-white/[0.12]"
          />
        </div>

        <div className="flex h-8 items-center justify-between px-1">
          <label
            htmlFor="show-buildings"
            className="text-[10px] text-slate-400"
          >
            3D buildings
          </label>
          <Switch
            id="show-buildings"
            checked={showBuildings}
            onCheckedChange={onToggleBuildings}
            aria-label="Toggle 3D building massing"
            className="data-checked:bg-teal-300 data-unchecked:bg-white/[0.14] [&_[data-slot=switch-thumb]]:bg-white"
          />
        </div>

        <p className="mt-1 px-1 text-[9.5px] leading-4 text-slate-500">
          OZP data retrieved 1 Dec 2026
        </p>
      </div>
    </Card>
  );
}
