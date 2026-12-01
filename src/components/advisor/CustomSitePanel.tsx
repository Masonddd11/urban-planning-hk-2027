"use client";

import { X } from "lucide-react";
import { formatArea } from "@/lib/planning-math";
import type { CustomSiteAnalysis } from "@/lib/site";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import MassingControls, { type MassingSandboxProps } from "./MassingControls";
import ProFormaPanel from "./ProFormaPanel";
import DebateTabs, { type DebatePanelProps } from "./DebateTabs";
import PlanningAdvisorPanel from "./PlanningAdvisorPanel";

type Props = {
  areaSqm: number;
  vertexCount: number;
  analysis: CustomSiteAnalysis | null;
  loading: boolean;
  error: string | null;
  query: string;
  onQueryChange: (value: string) => void;
  onAsk: () => void;
  onRetry: () => void;
  onClose: () => void;
  massing: MassingSandboxProps;
  debate: DebatePanelProps;
  onExportBrief: () => void;
};

function Stat({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <div className="px-3 py-2.5">
      <p className="label text-[9px]">{label}</p>
      <p className="num mt-1 text-[17px] font-semibold leading-none text-white">
        {value}
      </p>
      <p className="mt-1 truncate text-[10px] leading-4 text-slate-500">
        {detail}
      </p>
    </div>
  );
}

export default function CustomSitePanel({
  areaSqm,
  vertexCount,
  analysis,
  loading,
  error,
  query,
  onQueryChange,
  onAsk,
  onRetry,
  onClose,
  massing,
  debate,
  onExportBrief,
}: Props) {
  const outsideShare =
    analysis?.composition.find((slice) => slice.label === "Outside OZP")
      ?.percent ?? 0;
  const zonedShare = Math.max(0, 100 - outsideShare);

  return (
    <aside className="drawer-enter pointer-events-auto flex max-h-full w-full max-w-[440px] flex-col overflow-hidden">
      <Card className="hud-material flex max-h-full flex-col gap-0 rounded-[20px] ring-0 [--card-spacing:0px]">
        <div className="flex items-start justify-between gap-3 px-4 pb-3 pt-3.5">
          <div className="min-w-0">
            <p className="label">Custom site</p>
            <h2 className="mt-1.5 truncate text-[15px] font-semibold tracking-[-0.015em] text-white">
              Drawn boundary
            </h2>
            <p className="mt-1 text-[10.5px] text-slate-400">
              {formatArea(areaSqm)}
              <span className="px-1.5 text-slate-600">·</span>
              {vertexCount} vertices
            </p>
          </div>
          <Button
            type="button"
            variant="hud-ghost"
            size="icon-sm"
            onClick={onClose}
            className="-mr-1 shrink-0 rounded-full"
            aria-label="Close site panel"
          >
            <X className="size-3" />
          </Button>
        </div>

        <div className="scroll-fade flex-1 space-y-5 overflow-y-auto px-4 pb-6 pt-1">
        {loading ? (
          <div className="animate-pulse space-y-2 rounded-[14px] bg-white/[0.03] p-3 motion-reduce:animate-none">
            <div className="h-3 w-3/4 rounded bg-white/[0.08]" />
            <div className="h-3 w-1/2 rounded bg-white/[0.05]" />
            <div className="h-24 rounded-lg bg-white/[0.04]" />
            <p className="text-[10px] text-slate-500">
              Clipping the site against OZP zones, transit and terrain...
            </p>
          </div>
        ) : null}

        {error ? (
          <div className="rounded-[12px] bg-rose-400/[0.07] px-3 py-2.5">
            <p className="text-[10.5px] leading-4 text-rose-100/85">{error}</p>
            <Button
              type="button"
              variant="hud-ghost"
              size="xs"
              onClick={onRetry}
              className="mt-1.5 h-5 px-0 text-[10px] font-medium text-rose-200 hover:text-rose-100"
            >
              Retry analysis
            </Button>
          </div>
        ) : null}

        {analysis ? (
          <>
            <section>
              <div className="hud-surface grid grid-cols-2 overflow-hidden">
                <Stat
                  label="Site area"
                  value={`${analysis.site.areaHectares.toFixed(1)} ha`}
                  detail={`${analysis.site.areaSqm.toLocaleString()} m²`}
                />
                <Stat
                  label="Nearest bus stop"
                  value={
                    analysis.transitAccess.nearestStopMeters === null
                      ? "—"
                      : analysis.transitAccess.nearestStopMeters === 0
                        ? "On site"
                        : `${analysis.transitAccess.nearestStopMeters} m`
                  }
                  detail={
                    analysis.transitAccess.nearestStopName ??
                    "No stop in the loaded dataset"
                  }
                />
                <Stat
                  label="Average slope"
                  value={
                    analysis.terrain.avgSlopeDeg === null
                      ? "—"
                      : `${analysis.terrain.avgSlopeDeg.toFixed(1)}°`
                  }
                  detail={
                    analysis.terrain.maxSlopeDeg === null
                      ? "Terrain not loaded"
                      : `Max ${analysis.terrain.maxSlopeDeg.toFixed(1)}°`
                  }
                />
                <Stat
                  label="OZP zones crossed"
                  value={String(analysis.zones.length)}
                  detail={`${analysis.zones.filter((zone) => zone.sharePct >= 1).length} covering 1% or more`}
                />
              </div>
            </section>

            <section>
              <div className="flex items-baseline justify-between">
                <h3 className="label">Site composition</h3>
                <span className="num text-[9.5px] text-slate-500">
                  {zonedShare.toFixed(0)}% zoned
                </span>
              </div>
              <div className="mt-2 flex h-1.5 gap-px overflow-hidden rounded-full bg-white/[0.06]">
                {analysis.composition.map((slice) => (
                  <div
                    key={`${slice.category}-${slice.label}`}
                    style={{
                      width: `${slice.percent}%`,
                      backgroundColor: slice.color,
                    }}
                    title={`${slice.label} ${slice.percent}%`}
                  />
                ))}
              </div>
              <div className="mt-2 space-y-1">
                {analysis.composition.map((slice) => (
                  <div
                    key={`${slice.category}-${slice.label}`}
                    className="flex items-center justify-between gap-2 px-0.5 text-[10.5px]"
                  >
                    <span className="flex items-center gap-2 text-slate-400">
                      <span
                        className="size-1.5 rounded-[2px]"
                        style={{ backgroundColor: slice.color }}
                      />
                      {slice.label}
                    </span>
                    <span className="num text-slate-300">
                      {slice.percent.toFixed(1)}%
                    </span>
                  </div>
                ))}
              </div>
            </section>

            <section>
              <h3 className="label">Zones crossed</h3>
              <ul className="mt-1.5 space-y-1">
                {analysis.zones.slice(0, 6).map((zone) => (
                  <li
                    key={`${zone.id}-${zone.zoneCode}`}
                    className="flex items-center justify-between gap-2 text-[10.5px]"
                  >
                    <span className="min-w-0 truncate text-slate-300">
                      {zone.zoneCode}
                      <span className="px-1.5 text-slate-600">·</span>
                      <span className="text-slate-500">{zone.planNo}</span>
                    </span>
                    <span className="num shrink-0 text-slate-400">
                      {zone.sharePct.toFixed(1)}%
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 px-0.5 text-[9px] leading-[1.5] text-slate-500">
                A drawn site can span several plans, so statutory permissions
                are not merged: the advisor returns “Not loaded” rather than
                applying one plan&apos;s Column 1/2 lists to the whole boundary.
              </p>
            </section>

            <MassingControls
              metrics={massing.metrics}
              template={massing.template}
              onTemplateChange={massing.onTemplateChange}
              storeys={massing.storeys}
              onStoreysChange={massing.onStoreysChange}
              coverage={massing.coverage}
              onCoverageChange={massing.onCoverageChange}
              visible={massing.visible}
              onVisibleChange={massing.onVisibleChange}
            />

            <ProFormaPanel
              key={massing.template}
              gfaSqm={massing.metrics.gfaSqm}
              template={massing.template}
            />

            <section>
              <h3 className="label">Ask the planning advisor</h3>
              <p className="mt-1.5 text-[10.5px] leading-4 text-slate-500">
                Grounded in this boundary, its composition, constraints,
                transit, terrain and the zones it crosses.
              </p>
              <form
                className="mt-2 flex gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  onAsk();
                }}
              >
                <Input
                  value={query}
                  onChange={(event) => onQueryChange(event.target.value)}
                  placeholder="e.g. Is this site viable for a logistics hub?"
                  className="h-9 min-w-0 flex-1 rounded-[10px] border-0 bg-white/[0.05] px-3 text-[11.5px] text-slate-200 placeholder:text-slate-600 focus-visible:ring-1 focus-visible:ring-teal-300/40 dark:bg-white/[0.05]"
                  disabled={loading}
                />
                <Button
                  type="submit"
                  variant="hud-primary"
                  size="lg"
                  disabled={loading}
                  className="h-9 shrink-0 rounded-[10px] px-3 text-[11px] font-semibold disabled:cursor-wait disabled:opacity-60"
                >
                  {loading ? "Analyzing..." : "Ask AI"}
                </Button>
              </form>

              <div className="mt-3">
                <PlanningAdvisorPanel advisor={analysis.advisor} />
              </div>

              <div className="mt-3">
                <DebateTabs {...debate} />
              </div>

              <Button
                type="button"
                variant="hud"
                size="lg"
                onClick={onExportBrief}
                className="mt-3 flex h-9 w-full items-center justify-center gap-2 rounded-[10px] text-[11px]"
              >
                Export feasibility brief (.md)
              </Button>
            </section>
          </>
        ) : null}

        <p className="border-t border-white/[0.05] pt-3 text-[9.5px] leading-[1.55] text-slate-500">
          Exploratory planning insights only. Not legal advice or a Town Planning
          Board determination. Custom-site areas are computed from the drawn
          polygon and may differ from surveyed boundaries.
        </p>
        </div>
      </Card>
    </aside>
  );
}
