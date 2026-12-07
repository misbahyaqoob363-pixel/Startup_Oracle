"use client";

import React, { useMemo, useState } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ProjectionMonth } from "@/types";
import { compactMoney, fullNumber } from "@/lib/format";
import { Tabs } from "@/components/ui";

type View = "cash" | "pnl" | "customers";

export default function ProjectionChart({
  data,
  currency,
  breakevenMonth,
  baseline,
  height = 280,
}: {
  data: ProjectionMonth[];
  currency: "PKR" | "USD";
  breakevenMonth?: number | null;
  /** Optional original projection, drawn as a faint dashed line for comparison. */
  baseline?: ProjectionMonth[] | null;
  height?: number;
}) {
  const [view, setView] = useState<View>("cash");
  const rows = useMemo(
    () =>
      data.map((d, i) => ({
        ...d,
        b_cash: baseline?.[i]?.cash,
        b_revenue: baseline?.[i]?.revenue,
        b_customers: baseline?.[i]?.customers,
      })),
    [data, baseline]
  );
  const fmt = (v: number) => compactMoney(v, currency);
  const minCash = Math.min(...data.map((d) => d.cash));
  const lowMonth = data.find((d) => d.cash === minCash)?.month;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Tabs<View>
          value={view}
          onChange={setView}
          items={[
            { value: "cash", label: "Cash balance" },
            { value: "pnl", label: "Revenue vs costs" },
            { value: "customers", label: "Customers" },
          ]}
        />
        <div className="flex flex-wrap items-center gap-4 text-[12px] text-ink-3">
          {view === "cash" && (
            <>
              <Legend color="var(--chart-1)" label="Cash in the bank" />
              {minCash < 0 && <span>Lowest point: {fmt(minCash)} in month {lowMonth}</span>}
            </>
          )}
          {view === "pnl" && (
            <>
              <Legend color="var(--chart-1)" label="Revenue" />
              <Legend color="var(--chart-4)" label="Total costs" dashed />
            </>
          )}
          {view === "customers" && <Legend color="var(--chart-2)" label="Active customers" />}
          {baseline && <Legend color="var(--text-3)" label="Original" dashed />}
        </div>
      </div>
      <div className="w-full" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} margin={{ top: 8, right: 12, bottom: 0, left: 4 }}>
            <defs>
              <linearGradient id="cashFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.22} />
                <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0.02} />
              </linearGradient>
              <linearGradient id="custFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--chart-2)" stopOpacity={0.2} />
                <stop offset="100%" stopColor="var(--chart-2)" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
            <XAxis
              dataKey="month"
              tickLine={false}
              axisLine={{ stroke: "var(--border)" }}
              tick={{ fill: "var(--text-3)", fontSize: 11.5 }}
              tickFormatter={(m) => `M${m}`}
              interval={2}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              tick={{ fill: "var(--text-3)", fontSize: 11.5 }}
              tickFormatter={(v) => (view === "customers" ? fullNumber(v) : fmt(v).replace("PKR ", ""))}
              width={view === "customers" ? 44 : 56}
            />
            <Tooltip
              cursor={{ stroke: "var(--border-strong)" }}
              content={({ active, payload, label }) => {
                if (!active || !payload?.length) return null;
                const p = payload[0].payload as ProjectionMonth;
                return (
                  <div className="material-strong rounded-xl border border-line px-3.5 py-2.5 text-[12.5px] shadow-pop">
                    <div className="mb-1 font-semibold text-ink">Month {label}</div>
                    <Row k="Revenue" v={fmt(p.revenue)} />
                    <Row k="Costs" v={fmt(p.costs)} />
                    <Row k="Net" v={fmt(p.net)} tone={p.net >= 0 ? "text-positive" : "text-danger"} />
                    <Row k="Cash" v={fmt(p.cash)} tone={p.cash >= 0 ? "text-ink" : "text-danger"} />
                    <Row k="Customers" v={fullNumber(p.customers)} />
                  </div>
                );
              }}
            />
            {view !== "customers" && <ReferenceLine y={0} stroke="var(--border-strong)" />}
            {breakevenMonth && breakevenMonth <= 24 && (
              <ReferenceLine
                x={breakevenMonth}
                stroke="var(--positive)"
                strokeDasharray="4 4"
                label={{ value: "Profitable", position: breakevenMonth <= 3 ? "insideTopLeft" : "insideTopRight", fill: "var(--positive)", fontSize: 11, offset: 8 }}
              />
            )}
            {baseline && (
              <Line
                type="monotone"
                dataKey={view === "cash" ? "b_cash" : view === "pnl" ? "b_revenue" : "b_customers"}
                stroke="var(--text-3)"
                strokeOpacity={0.6}
                strokeWidth={1.5}
                strokeDasharray="3 4"
                dot={false}
                isAnimationActive={false}
              />
            )}
            {view === "cash" && (
              <Area type="monotone" dataKey="cash" stroke="var(--chart-1)" strokeWidth={2} fill="url(#cashFill)" animationDuration={500} />
            )}
            {view === "pnl" && (
              <>
                <Line type="monotone" dataKey="revenue" stroke="var(--chart-1)" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="costs" stroke="var(--chart-4)" strokeWidth={2} strokeDasharray="5 4" dot={false} />
              </>
            )}
            {view === "customers" && (
              <Area type="monotone" dataKey="customers" stroke="var(--chart-2)" strokeWidth={2} fill="url(#custFill)" />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function Legend({ color, label, dashed }: { color: string; label: string; dashed?: boolean }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="inline-block h-0 w-4 border-t-2" style={{ borderColor: color, borderStyle: dashed ? "dashed" : "solid" }} />
      {label}
    </span>
  );
}

function Row({ k, v, tone = "text-ink" }: { k: string; v: string; tone?: string }) {
  return (
    <div className="flex justify-between gap-6">
      <span className="text-ink-3">{k}</span>
      <span className={`tabular font-medium ${tone}`}>{v}</span>
    </div>
  );
}
