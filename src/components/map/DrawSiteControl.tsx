"use client";

type Props = {
  drawMode: boolean;
  siteLabel: string | null;
  onStart: () => void;
  onCancel: () => void;
  onClear: () => void;
};

export default function DrawSiteControl({
  drawMode,
  siteLabel,
  onStart,
  onCancel,
  onClear,
}: Props) {
  if (drawMode) {
    return (
      <div className="pointer-events-none">
        <div className="hud-material pointer-events-auto flex items-center gap-3 rounded-full py-2 pl-3.5 pr-2 text-[10.5px] text-slate-300">
          <span className="size-1.5 animate-pulse rounded-full bg-teal-300 motion-reduce:animate-none" />
          <span className="whitespace-nowrap">
            Click to add vertices · click the first point or double-click to
            finish
          </span>
          <button
            type="button"
            onClick={onCancel}
            className="pressable shrink-0 rounded-full bg-white/[0.08] px-2.5 py-1 text-[10px] text-slate-200 hover:bg-white/[0.12]"
          >
            Cancel
          </button>
        </div>
      </div>
    );
  }

  if (siteLabel) {
    return (
      <div className="pointer-events-none">
        <div className="hud-material pointer-events-auto flex items-center gap-3 rounded-full px-3.5 py-2 text-[10.5px] text-slate-300">
          <span className="size-1.5 rounded-full bg-teal-300" />
          <span className="whitespace-nowrap">
            Custom site ·{" "}
            <span className="num text-slate-100">{siteLabel}</span>
          </span>
          <button
            type="button"
            onClick={onStart}
            className="pressable rounded-full bg-white/[0.08] px-2.5 py-1 text-[10px] text-slate-200 hover:bg-white/[0.12]"
          >
            Redraw
          </button>
          <button
            type="button"
            onClick={onClear}
            className="pressable rounded-full px-1.5 py-1 text-[10px] text-slate-400 hover:text-slate-200"
          >
            Clear
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="pointer-events-none">
      <button
        type="button"
        onClick={onStart}
        className="hud-material pressable pointer-events-auto flex items-center gap-2 rounded-full px-3.5 py-2 text-[11px] font-medium text-slate-200 hover:text-white"
      >
        <svg width="11" height="11" viewBox="0 0 11 11" fill="none" aria-hidden="true">
          <path
            d="M7.4 1.6 9.4 3.6 3.6 9.4H1.6V7.4L7.4 1.6Z"
            stroke="currentColor"
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
        </svg>
        Draw site
      </button>
    </div>
  );
}
