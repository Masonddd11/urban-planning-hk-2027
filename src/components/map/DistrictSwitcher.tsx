"use client";

import { DISTRICT_PRESETS } from "@/lib/map-config";

type Props = {
  activeDistrict: string;
  onDistrictChange: (id: string) => void;
};

export default function DistrictSwitcher({
  activeDistrict,
  onDistrictChange,
}: Props) {
  return (
    <div className="hud-material pointer-events-auto w-full max-w-[380px] rounded-[18px] p-2.5">
      <div className="flex items-center gap-2.5 px-1.5 pb-2.5 pt-1">
        <div className="grid size-8 shrink-0 place-items-center rounded-[10px] bg-white/[0.07] text-[10px] font-semibold tracking-[0.02em] text-teal-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]">
          HK
        </div>
        <div className="min-w-0">
          <p className="truncate text-[13px] font-semibold tracking-[-0.01em] text-white">
            Hong Kong 3D Planning Advisor
          </p>
          <p className="truncate text-[10.5px] leading-4 text-slate-400">
            Northern Metropolis · OZP decision support
          </p>
        </div>
      </div>

      <nav aria-label="District presets" className="grid gap-px">
        {DISTRICT_PRESETS.map((district) => {
          const active = activeDistrict === district.id;

          return (
            <button
              key={district.id}
              type="button"
              onClick={() => onDistrictChange(district.id)}
              aria-current={active ? "true" : undefined}
              className={`pressable group flex h-9 w-full items-center justify-between rounded-[10px] px-2.5 text-left ${
                active
                  ? "bg-white/[0.07] text-white"
                  : "text-slate-300 hover:bg-white/[0.045] hover:text-white"
              }`}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <span
                  className={`size-1.5 shrink-0 rounded-full transition-colors ${
                    active
                      ? "bg-teal-300 shadow-[0_0_8px_rgba(94,234,212,0.7)]"
                      : "bg-white/20 group-hover:bg-white/35"
                  }`}
                />
                <span className="truncate text-[12px] font-medium tracking-[-0.005em]">
                  {district.name}
                </span>
              </span>
              <span
                className={`shrink-0 pl-3 text-[9px] font-semibold uppercase tracking-[0.09em] ${
                  active
                    ? "text-teal-200/90"
                    : "text-slate-500 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
                }`}
              >
                {active ? "Viewing" : "Fly"}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
