"use client";

import { useState } from "react";
import { ArrowRight, X } from "lucide-react";
import type { AdvisorResponse } from "@/lib/advisor-schema";
import type { RezoneResponse, ZoneDetailsResponse } from "@/lib/api-types";
import { ZONE_CATEGORIES, type ZoneCategoryKey } from "@/lib/zone-colors";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import MassingControls, { type MassingSandboxProps } from "./MassingControls";
import ProFormaPanel from "./ProFormaPanel";
import DebateTabs, { type DebatePanelProps } from "./DebateTabs";
import PlanningAdvisorPanel from "./PlanningAdvisorPanel";
import RezoneSimulator from "./RezoneSimulator";
import ScenarioHistory from "./ScenarioHistory";

type PanelTab = "overview" | "advisor" | "scenario";

type Props = {
  details: ZoneDetailsResponse | null;
  loading: boolean;
  error: string | null;
  onClose: () => void;
  userQuery: string;
  onUserQueryChange: (value: string) => void;
  onAskAdvisor: () => void;
  advisorLoading: boolean;
  advisor: AdvisorResponse | null;
  advisorError: string | null;
  onRetryAdvisor: () => void;
  proposedCategory: ZoneCategoryKey | null;
  onProposedCategoryChange: (category: ZoneCategoryKey) => void;
  onSimulate: () => void;
  isSimulating: boolean;
  rezone: RezoneResponse | null;
  onResetRezone: () => void;
  onSaveScenario: () => void;
  isSavingScenario: boolean;
  saveMessage: string | null;
  scenarioRefreshKey: number;
  massing: MassingSandboxProps;
  debate: DebatePanelProps;
  onExportBrief: () => void;
};

function zoneColor(category: ZoneCategoryKey) {
  return (
    ZONE_CATEGORIES.find((item) => item.key === category)?.color ?? "#E9C46A"
  );
}

function zoneLabel(category: ZoneCategoryKey) {
  return (
    ZONE_CATEGORIES.find((item) => item.key === category)?.label ?? category
  );
}

function formatDistance(meters: number | null) {
  if (meters === null) return "—";
  if (meters >= 1000) return `${(meters / 1000).toFixed(1)} km`;
  return `${Math.round(meters)} m`;
}

function Kpi({
  label,
  value,
  detail,
  detailTitle,
  className = "",
}: {
  label: string;
  value: string;
  detail: string;
  detailTitle?: string;
  className?: string;
}) {
  return (
    <div className={`px-3 py-2.5 ${className}`}>
      <p className="label text-[9.5px]">{label}</p>
      <p className="num mt-1 text-[19px] font-semibold leading-none text-white">
        {value}
      </p>
      <p
        className="mt-1 truncate text-[10px] leading-4 text-slate-500"
        title={detailTitle}
      >
        {detail}
      </p>
    </div>
  );
}

function UseList({
  title,
  uses,
  tone,
}: {
  title: string;
  uses: string[];
  tone: "permitted" | "permission";
}) {
  return (
    <AccordionItem value={tone} className="border-white/[0.06]">
      <AccordionTrigger className="py-2.5 text-[10.5px] font-medium text-slate-300 hover:no-underline">
        <span className="flex w-full items-center justify-between gap-2 pr-2">
          <span>{title}</span>
          <span className="num text-[9.5px] text-slate-500">
            {uses.length}
          </span>
        </span>
      </AccordionTrigger>
      <AccordionContent className="pb-2.5 pt-0">
        {uses.length ? (
          <ul className="space-y-1.5">
            {uses.map((use) => (
              <li
                key={use}
                className="flex gap-2 text-[10.5px] leading-4 text-slate-400"
              >
                <span
                  className={`mt-[6px] size-1 shrink-0 rounded-full ${
                    tone === "permitted" ? "bg-emerald-300/80" : "bg-amber-300/80"
                  }`}
                />
                {use}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[10px] leading-4 text-slate-500">
            No schedule loaded for this annotation. The advisor will not assert
            statutory permissions from an empty list.
          </p>
        )}
      </AccordionContent>
    </AccordionItem>
  );
}

function InspectorHeader({
  zone,
  onClose,
}: {
  zone: ZoneDetailsResponse["zone"];
  onClose: () => void;
}) {
  const accent = zoneColor(zone.zoneCategory);

  return (
    <div className="flex items-start justify-between gap-3 px-4 pb-3 pt-3.5">
      <div className="min-w-0">
        <p className="label">Parcel inspector</p>
        <div className="mt-1.5 flex items-center gap-2">
          <h2 className="truncate text-[15px] font-semibold tracking-[-0.015em] text-white">
            {zone.zoneCode}
          </h2>
          <Badge
            variant="outline"
            className="h-5 shrink-0 border-0 px-2 text-[9.5px] font-medium tracking-[-0.005em]"
            style={{ backgroundColor: `${accent}1f`, color: accent }}
          >
            {zoneLabel(zone.zoneCategory)}
          </Badge>
        </div>
        <p className="mt-1 text-[10.5px] text-slate-400">
          {zone.planNo}
          <span className="px-1.5 text-slate-600">·</span>
          {zone.areaHectares.toFixed(2)} ha
        </p>
      </div>
      <Button
        type="button"
        variant="hud-ghost"
        size="icon-sm"
        onClick={onClose}
        className="-mr-1 shrink-0 rounded-full"
        aria-label="Close inspector"
      >
        <X className="size-3" />
      </Button>
    </div>
  );
}

function PanelTabs() {
  return (
    <div className="border-b border-white/[0.06] px-4 pb-2.5">
      <TabsList
        className="h-8 w-full rounded-[9px] bg-white/[0.055] p-0.5"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
        }}
      >
        <TabsTrigger
          value="overview"
          className="h-7 rounded-[7px] text-[10.5px] data-active:bg-white/[0.12] data-active:text-white"
        >
          Overview
        </TabsTrigger>
        <TabsTrigger
          value="advisor"
          className="h-7 rounded-[7px] text-[10.5px] data-active:bg-white/[0.12] data-active:text-white"
        >
          Advisor
        </TabsTrigger>
        <TabsTrigger
          value="scenario"
          className="h-7 rounded-[7px] text-[10.5px] data-active:bg-white/[0.12] data-active:text-white"
        >
          Scenario
        </TabsTrigger>
      </TabsList>
    </div>
  );
}

export default function ParcelInspector({
  details,
  loading,
  error,
  onClose,
  userQuery,
  onUserQueryChange,
  onAskAdvisor,
  advisorLoading,
  advisor,
  advisorError,
  onRetryAdvisor,
  proposedCategory,
  onProposedCategoryChange,
  onSimulate,
  isSimulating,
  rezone,
  onResetRezone,
  onSaveScenario,
  isSavingScenario,
  saveMessage,
  scenarioRefreshKey,
  massing,
  debate,
  onExportBrief,
}: Props) {
  const [mixRadius, setMixRadius] = useState<1 | 2>(1);
  const [activeTab, setActiveTab] = useState<PanelTab>("overview");

  if (loading) {
    return (
      <aside className="drawer-enter pointer-events-auto flex max-h-full w-full max-w-[460px] flex-col overflow-hidden">
        <Card className="hud-material flex max-h-full flex-col gap-0 rounded-[20px] ring-0 [--card-spacing:0px]">
          <div className="flex items-center justify-between px-4 pb-3 pt-3.5">
            <p className="label">Parcel inspector</p>
            <Button
              type="button"
              variant="hud-ghost"
              size="icon-sm"
              onClick={onClose}
              className="-mr-1 rounded-full"
              aria-label="Close inspector"
            >
              <X className="size-3" />
            </Button>
          </div>
          <div className="animate-pulse space-y-3 px-4 pb-4 motion-reduce:animate-none">
            <div className="h-4 w-2/3 rounded bg-white/[0.08]" />
            <div className="h-3 w-1/2 rounded bg-white/[0.05]" />
            <div className="h-24 rounded-[14px] bg-white/[0.04]" />
            <div className="h-16 rounded-[14px] bg-white/[0.04]" />
            <div className="h-32 rounded-[14px] bg-white/[0.04]" />
          </div>
        </Card>
      </aside>
    );
  }

  if (error || !details) {
    return (
      <aside className="drawer-enter pointer-events-auto w-full max-w-[460px]">
        <Card className="hud-material gap-0 rounded-[20px] p-4 ring-0 [--card-spacing:0px]">
          <div className="flex items-center justify-between">
            <p className="label text-rose-200/80">Parcel inspector</p>
            <Button
              type="button"
              variant="hud-ghost"
              size="icon-sm"
              onClick={onClose}
              className="-mr-1 rounded-full"
              aria-label="Close inspector"
            >
              <X className="size-3" />
            </Button>
          </div>
          <p className="mt-3 text-[11.5px] leading-5 text-rose-100/80">
            {error ?? "No parcel selected."}
          </p>
        </Card>
      </aside>
    );
  }

  const { zone, adjacentConstraints } = details;
  const activeMix =
    mixRadius === 1 ? details.landUseMix1km : details.landUseMix2km;

  return (
    <aside className="drawer-enter pointer-events-auto flex max-h-full w-full max-w-[460px] flex-col overflow-hidden">
      <Card className="hud-material flex max-h-full flex-col gap-0 rounded-[20px] ring-0 [--card-spacing:0px]">
        <InspectorHeader zone={zone} onClose={onClose} />

        <Tabs
          value={activeTab}
          onValueChange={(value) => setActiveTab(value as PanelTab)}
          className="flex min-h-0 flex-1 flex-col gap-0"
        >
          <PanelTabs />

          <TabsContent
            value="overview"
            className="scroll-fade min-h-0 flex-1 overflow-y-auto px-4 pb-6 pt-4"
          >
            <div className="space-y-5">
              <section>
                <div className="hud-surface grid grid-cols-2 overflow-hidden">
                  <Kpi
                    label="Nearest bus stop"
                    value={formatDistance(details.transitAccess.nearestStopMeters)}
                    detail={
                      details.transitAccess.nearestStopName ??
                      "No stop in the loaded dataset"
                    }
                    detailTitle={
                      details.transitAccess.nearestStopName ?? undefined
                    }
                  />
                  <Kpi
                    label="Stops within 500 m"
                    value={String(details.transitAccess.stopsWithin500m)}
                    detail={`${details.transitAccess.stopsWithin1km} within 1 km`}
                    className="border-l border-white/[0.055]"
                  />
                  <Kpi
                    label="Average slope"
                    value={
                      zone.avgSlopeDeg === null
                        ? "—"
                        : `${zone.avgSlopeDeg.toFixed(1)}°`
                    }
                    detail={
                      zone.maxSlopeDeg === null
                        ? "Terrain not loaded"
                        : `Max ${zone.maxSlopeDeg.toFixed(1)}°`
                    }
                    className="border-t border-white/[0.055]"
                  />
                  <Kpi
                    label="Mean elevation"
                    value={
                      zone.meanElevationM === null
                        ? "—"
                        : `${Math.round(zone.meanElevationM)} m`
                    }
                    detail={
                      zone.terrainSamples
                        ? `${zone.terrainSamples.toLocaleString()} samples`
                        : "No DTM samples"
                    }
                    className="border-l border-t border-white/[0.055]"
                  />
                </div>
                <p className="mt-2 px-1 text-[9.5px] leading-[1.55] text-slate-500">
                  KMB/LWB bus stops · straight-line from the zone boundary, not a
                  walking route. Slope from the Lands Department 5 m DTM
                  (vegetation and elevated roads included); a screening flag, not
                  an engineering survey.
                </p>
              </section>

              <section>
                <div className="flex items-center justify-between">
                  <h3 className="label">Neighborhood mix</h3>
                  <Tabs
                    value={String(mixRadius)}
                    onValueChange={(value) =>
                      setMixRadius(Number(value) as 1 | 2)
                    }
                  >
                    <TabsList className="h-6 rounded-[8px] bg-white/[0.055] p-0.5">
                      {[1, 2].map((radius) => (
                        <TabsTrigger
                          key={radius}
                          value={String(radius)}
                          className="h-5 rounded-[6px] px-2 text-[10px] data-active:bg-white/[0.12] data-active:text-white"
                        >
                          {radius} km
                        </TabsTrigger>
                      ))}
                    </TabsList>
                  </Tabs>
                </div>

                <div className="mt-2.5 flex h-1.5 gap-px overflow-hidden rounded-full bg-white/[0.06]">
                  {activeMix.map((slice) => (
                    <div
                      key={slice.category}
                      style={{
                        width: `${slice.percent}%`,
                        backgroundColor: slice.color,
                      }}
                      title={`${slice.label} ${slice.percent}%`}
                    />
                  ))}
                </div>

                <div className="mt-2 space-y-1">
                  {activeMix.length ? (
                    activeMix.map((slice) => (
                      <div
                        key={slice.category}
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
                    ))
                  ) : (
                    <p className="px-0.5 text-[10px] text-slate-500">
                      No zoned area inside this radius.
                    </p>
                  )}
                </div>
              </section>

              {adjacentConstraints.length ? (
                <section>
                  <div className="flex items-baseline justify-between">
                    <h3 className="label">Adjacent constraints</h3>
                    <span className="num text-[9.5px] text-slate-500">
                      {adjacentConstraints.length}
                    </span>
                  </div>
                  <ul className="mt-1.5 space-y-1">
                    {adjacentConstraints.slice(0, 5).map((constraint) => (
                      <li
                        key={`${constraint.id}-${constraint.distanceM}`}
                        className="flex items-center justify-between gap-2 text-[10.5px]"
                      >
                        <span className="flex min-w-0 items-center gap-2 text-slate-300">
                          <span className="size-1 shrink-0 rounded-full bg-amber-300/80" />
                          <span className="truncate">
                            {constraint.zoneCode}
                            <span className="px-1.5 text-slate-600">·</span>
                            {constraint.zoneCategory}
                          </span>
                        </span>
                        <span className="num shrink-0 text-slate-400">
                          {constraint.distanceM} m
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}

              <section>
                <h3 className="label">Statutory OZP Notes</h3>
                <p className="mt-2 text-[11.5px] leading-[1.6] text-slate-300">
                  {zone.planningIntention ??
                    "No planning intention loaded for this zone."}
                </p>
                <Accordion
                  type="multiple"
                  className="hud-surface mt-2.5 divide-y divide-white/[0.06] px-3"
                >
                  <UseList
                    title="Column 1 · Always permitted"
                    uses={zone.column1Uses}
                    tone="permitted"
                  />
                  <UseList
                    title="Column 2 · Permission required"
                    uses={zone.column2Uses}
                    tone="permission"
                  />
                </Accordion>
                {zone.remarks ? (
                  <p className="mt-2 px-1 text-[10px] leading-4 text-slate-500">
                    {zone.remarks}
                  </p>
                ) : null}
              </section>

              <Button
                type="button"
                variant="hud-primary"
                size="lg"
                onClick={() => setActiveTab("advisor")}
                className="h-10 w-full rounded-[10px] text-[11px] font-semibold"
              >
                Ask AI Planning Advisor
                <ArrowRight className="size-3.5" />
              </Button>
            </div>
          </TabsContent>

          <TabsContent
            value="advisor"
            className="scroll-fade min-h-0 flex-1 overflow-y-auto px-4 pb-6 pt-4"
          >
            <div className="space-y-4">
              <section>
                <h3 className="label">Ask the planning advisor</h3>
                <p className="mt-1.5 text-[10.5px] leading-4 text-slate-500">
                  Grounded in this parcel, its 1 km / 2 km mix, transit access,
                  terrain and the loaded OZP Notes.
                </p>
                <form
                  className="mt-2 flex gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    onAskAdvisor();
                  }}
                >
                  <Input
                    value={userQuery}
                    onChange={(event) => onUserQueryChange(event.target.value)}
                    placeholder="e.g. Is this better for logistics or I&T labs?"
                    className="h-9 min-w-0 flex-1 rounded-[10px] border-0 bg-white/[0.05] px-3 text-[11.5px] text-slate-200 placeholder:text-slate-600 focus-visible:ring-1 focus-visible:ring-teal-300/40 dark:bg-white/[0.05]"
                    disabled={advisorLoading}
                  />
                  <Button
                    type="submit"
                    variant="hud-primary"
                    size="lg"
                    disabled={advisorLoading}
                    className="h-9 shrink-0 rounded-[10px] px-3 text-[11px] font-semibold disabled:cursor-wait disabled:opacity-60"
                  >
                    {advisorLoading ? "Analyzing..." : "Ask AI"}
                  </Button>
                </form>

                {advisorLoading ? (
                  <div className="mt-3 animate-pulse space-y-2 rounded-[14px] bg-white/[0.03] p-3 motion-reduce:animate-none">
                    <div className="h-3 w-3/4 rounded bg-white/[0.08]" />
                    <div className="h-3 w-1/2 rounded bg-white/[0.05]" />
                    <div className="h-16 rounded-lg bg-white/[0.04]" />
                    <p className="text-[10px] text-slate-500">
                      Calculating spatial context & checking OZP rules...
                    </p>
                  </div>
                ) : null}

                {advisorError ? (
                  <div className="mt-3 rounded-[12px] bg-rose-400/[0.07] px-3 py-2.5">
                    <p className="text-[10.5px] leading-4 text-rose-100/85">
                      {advisorError}
                    </p>
                    <Button
                      type="button"
                      variant="hud-ghost"
                      size="xs"
                      onClick={onRetryAdvisor}
                      className="mt-1.5 h-5 px-0 text-[10px] font-medium text-rose-200 hover:text-rose-100"
                    >
                      Retry analysis
                    </Button>
                  </div>
                ) : null}

                {advisor ? <PlanningAdvisorPanel advisor={advisor} /> : null}
              </section>

              <DebateTabs {...debate} />

              <Button
                type="button"
                variant="hud"
                size="lg"
                onClick={onExportBrief}
                className="flex h-9 w-full items-center justify-center gap-2 rounded-[10px] text-[11px]"
              >
                Export feasibility brief (.md)
              </Button>
            </div>
          </TabsContent>

          <TabsContent
            value="scenario"
            className="scroll-fade min-h-0 flex-1 overflow-y-auto px-4 pb-6 pt-4"
          >
            <div className="space-y-5">
              <RezoneSimulator
                currentCategory={zone.zoneCategory}
                proposedCategory={proposedCategory}
                onProposedCategoryChange={onProposedCategoryChange}
                onSimulate={onSimulate}
                isSimulating={isSimulating}
                result={rezone}
                onReset={onResetRezone}
                onSave={onSaveScenario}
                isSaving={isSavingScenario}
                saveMessage={saveMessage}
              />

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

              <ScenarioHistory refreshKey={scenarioRefreshKey} />
            </div>
          </TabsContent>
        </Tabs>

        <p className="border-t border-white/[0.05] px-4 py-3 text-[9px] leading-[1.55] text-slate-500">
          Exploratory planning insights only. Not legal advice or a Town Planning
          Board determination. Verify all permissions against the current
          statutory plan and the Board&apos;s latest Notes.
        </p>
      </Card>
    </aside>
  );
}
