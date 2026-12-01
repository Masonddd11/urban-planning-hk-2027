"use client";

import { Button } from "@/components/ui/button";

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
          <Button
            type="button"
            variant="hud"
            size="sm"
            onClick={onCancel}
            className="h-7 rounded-full px-2.5 text-[10px]"
          >
            Cancel
          </Button>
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
          <Button
            type="button"
            variant="hud"
            size="sm"
            onClick={onStart}
            className="h-7 rounded-full px-2.5 text-[10px]"
          >
            Redraw
          </Button>
          <Button
            type="button"
            variant="hud-ghost"
            size="sm"
            onClick={onClear}
            className="h-7 rounded-full px-2 text-[10px]"
          >
            Clear
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="pointer-events-none">
      <Button
        type="button"
        variant="hud-material"
        size="lg"
        onClick={onStart}
        className="pointer-events-auto flex h-9 items-center gap-2 rounded-full px-3.5 text-[11px] font-medium"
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
      </Button>
    </div>
  );
}
