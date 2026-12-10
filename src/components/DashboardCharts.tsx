// The dashboard's charts. Kept apart so the charting library loads after the page is already showing.
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { COLORS, compact, nf, type ActionGroup } from "./dashboard-format";

const [C1, C2] = COLORS as [string, string, ...string[]];
const tooltipStyle = { background: "var(--card)", border: "1px solid var(--border)", borderRadius: 10, fontSize: 12, color: "var(--foreground)" } as const;
const axis = { stroke: "var(--muted-foreground)", fontSize: 11, tickLine: false, axisLine: false } as const;
// Legend words stay in the text colour; the dot beside them carries the series colour.
const legendText = (name: string) => <span style={{ color: "var(--muted-foreground)" }}>{name}</span>;

export function GrowthChart({ data }: { data: { day: string; new: number; total: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ left: -10, right: 8, top: 8 }}>
        <defs><linearGradient id="gw" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={C1} stopOpacity={0.55} /><stop offset="100%" stopColor={C1} stopOpacity={0} /></linearGradient></defs>
        <CartesianGrid stroke="var(--border)" vertical={false} />
        <XAxis dataKey="day" {...axis} tickFormatter={(d: string) => d.slice(5)} minTickGap={24} />
        <YAxis {...axis} tickFormatter={(v: number) => compact.format(v)} />
        <Tooltip contentStyle={tooltipStyle} formatter={(v: number, n: string) => [nf.format(v), n === "total" ? "Wallets created through Loop" : "New that day"]} labelFormatter={(d: string) => d} />
        <Area type="monotone" dataKey="total" stroke={C1} strokeWidth={2.5} fill="url(#gw)" />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function MixChart({ data }: { data: { name: string; value: number; color: string }[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <PieChart>
        <Pie data={data} dataKey="value" nameKey="name" innerRadius="58%" outerRadius="85%" paddingAngle={2} stroke="var(--card)">
          {data.map((d) => <Cell key={d.name} fill={d.color} />)}
        </Pie>
        <Tooltip contentStyle={tooltipStyle} itemStyle={{ color: "var(--foreground)" }} formatter={(v: number) => nf.format(v)} />
        <Legend iconType="circle" wrapperStyle={{ fontSize: 11 }} formatter={legendText} />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function TransfersChart({ data }: { data: { day: string; n: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ left: -10, right: 8, top: 8 }}>
        <defs><linearGradient id="gt" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={C2} stopOpacity={0.5} /><stop offset="100%" stopColor={C2} stopOpacity={0} /></linearGradient></defs>
        <CartesianGrid stroke="var(--border)" vertical={false} />
        <XAxis dataKey="day" {...axis} tickFormatter={(d: string) => d.slice(5)} minTickGap={24} />
        <YAxis {...axis} tickFormatter={(v: number) => compact.format(v)} />
        <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => [nf.format(v), "Transfers"]} labelFormatter={(d: string) => d} />
        <Area type="monotone" dataKey="n" stroke={C2} strokeWidth={2.5} fill="url(#gt)" />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function TokensChart({ data }: { data: { day: string; names: string[]; total: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ left: -10, right: 8, top: 8 }}>
        <defs><linearGradient id="gk" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={COLORS[2]} stopOpacity={0.5} /><stop offset="100%" stopColor={COLORS[2]} stopOpacity={0} /></linearGradient></defs>
        <CartesianGrid stroke="var(--border)" vertical={false} />
        <XAxis dataKey="day" {...axis} tickFormatter={(d: string) => d.slice(5)} minTickGap={24} />
        <YAxis {...axis} allowDecimals={false} />
        <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => [nf.format(v), "Tokens"]} labelFormatter={(d: string, p) => { const names = (p?.[0]?.payload as { names?: string[] } | undefined)?.names; return names?.length ? `${d} · new: ${names.join(", ")}` : d; }} />
        <Area type="stepAfter" dataKey="total" stroke={COLORS[2]} strokeWidth={2.5} fill="url(#gk)" />
      </AreaChart>
    </ResponsiveContainer>
  );
}

/** Only what happened that day, with the total, so it is short enough to be seen in full. */
function ActionsTip({ active, payload, label: day }: { active?: boolean; payload?: { name?: string; value?: number; color?: string }[]; label?: string }) {
  const items = (payload ?? []).filter((p) => p.value);
  if (!active || !items.length) return null;
  return (
    <div style={{ ...tooltipStyle, padding: "8px 10px", minWidth: 200 }}>
      <p className="mb-1 font-medium">{day}</p>
      {items.map((p) => (
        <p key={p.name} className="flex items-center gap-2">
          <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: p.color }} />
          <span className="text-muted-foreground">{p.name}</span>
          <span className="ml-auto pl-3 tabular-nums">{nf.format(p.value!)}</span>
        </p>
      ))}
      <p className="mt-1 flex border-t pt-1"><span>Total</span><span className="ml-auto tabular-nums">{nf.format(items.reduce((a, p) => a + p.value!, 0))}</span></p>
    </div>
  );
}

export function ActionsChart({ data, series }: { data: Record<string, string | number>[]; series: ActionGroup[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ left: -10, right: 8, top: 8 }}>
        <CartesianGrid stroke="var(--border)" vertical={false} />
        <XAxis dataKey="day" {...axis} tickFormatter={(d: string) => d.slice(5)} minTickGap={16} />
        <YAxis {...axis} allowDecimals={false} />
        <Tooltip content={<ActionsTip />} cursor={{ fill: "var(--secondary)", opacity: 0.4 }} wrapperStyle={{ zIndex: 20 }} />
        <Legend iconType="circle" wrapperStyle={{ fontSize: 11 }} formatter={legendText} />
        {series.map((g, i) => <Bar key={g.key} dataKey={g.key} name={g.label} stackId="a" fill={g.color} radius={i === series.length - 1 ? [4, 4, 0, 0] : 0} />)}
      </BarChart>
    </ResponsiveContainer>
  );
}
