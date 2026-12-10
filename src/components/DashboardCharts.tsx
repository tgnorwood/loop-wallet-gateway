// The dashboard's charts. Kept apart so the charting library loads after the page is already showing.
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { COLORS, compact, label, nf } from "./dashboard-format";

const [C1, C2] = COLORS as [string, string, ...string[]];
const tooltipStyle = { background: "var(--card)", border: "1px solid var(--border)", borderRadius: 10, fontSize: 12, color: "var(--foreground)" } as const;
const axis = { stroke: "var(--muted-foreground)", fontSize: 11, tickLine: false, axisLine: false } as const;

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

export function MixChart({ data }: { data: { name: string; value: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <PieChart>
        <Pie data={data} dataKey="value" nameKey="name" innerRadius="58%" outerRadius="85%" paddingAngle={2} stroke="var(--card)">
          {data.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
        </Pie>
        <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => nf.format(v)} />
        <Legend iconType="circle" wrapperStyle={{ fontSize: 11 }} />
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

export function ActionsChart({ data, types }: { data: Record<string, string | number>[]; types: string[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ left: -10, right: 8, top: 8 }}>
        <CartesianGrid stroke="var(--border)" vertical={false} />
        <XAxis dataKey="day" {...axis} tickFormatter={(d: string) => d.slice(5)} minTickGap={16} />
        <YAxis {...axis} allowDecimals={false} />
        <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "var(--secondary)", opacity: 0.4 }} />
        {types.map((ty, i) => <Bar key={ty} dataKey={ty} name={label(ty)} stackId="a" fill={COLORS[i % COLORS.length]} radius={i === types.length - 1 ? [4, 4, 0, 0] : 0} />)}
      </BarChart>
    </ResponsiveContainer>
  );
}
