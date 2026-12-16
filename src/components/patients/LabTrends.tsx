import { useMemo, useState } from 'react';
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { LabResultItem } from '../../types';
import { GlassCard } from '../ui/GlassCard';

type Result = LabResultItem & { date: string };

function groupResults(results: Result[]) {
  const groups = new Map<string, { label: string; points: { date: string; value: number }[] }>();
  for (const { parameter, unit, date, value } of results) {
    // Don't convert inequalities, qualitative results or unknown units into exact measurements.
    if (!parameter.trim() || !unit.trim() || !/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(value.trim())
      || !Number.isFinite(Number(value)) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date))) continue;
    const key = JSON.stringify([parameter, unit]);
    if (!groups.has(key)) groups.set(key, { label: `${parameter} (${unit})`, points: [] });
    groups.get(key)!.points.push({ date, value: Number(value) });
  }
  for (const [key, { points }] of groups) {
    points.sort((a, b) => a.date.localeCompare(b.date));
    if (points[0].date === points[points.length - 1].date) groups.delete(key);
  }
  return groups;
}

export function LabTrends({ results }: { results: Result[] }) {
  const groups = useMemo(() => groupResults(results), [results]);
  const [selected, setSelected] = useState('');
  const key = groups.has(selected) ? selected : groups.keys().next().value;
  if (!key) return null;
  const { label, points } = groups.get(key)!;

  return (
    <GlassCard hover={false} padding="sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold text-app">Lab trends</h3>
        <select aria-label="Lab trend" value={key} onChange={e => setSelected(e.target.value)}
          className="max-w-full rounded-lg border border-[var(--border)] bg-[var(--surface-solid)] p-2 text-sm text-app focus-ring">
          {Array.from(groups, ([id, group]) => <option key={id} value={id}>{group.label}</option>)}
        </select>
      </div>
      <p className="my-2 text-xs text-app-muted">Numeric results across all visits, in visit order</p>
      <ResponsiveContainer width="100%" height={150}>
        <LineChart data={points} margin={{ top: 8, right: 12 }}>
          <XAxis dataKey="date" fontSize={11} stroke="var(--text-muted)" minTickGap={16} />
          <YAxis width={48} fontSize={11} stroke="var(--text-muted)" domain={['auto', 'auto']} />
          <Tooltip contentStyle={{ background: 'var(--surface-solid)', borderColor: 'var(--border)', borderRadius: 10 }} />
          <Line dataKey="value" name={label} stroke="var(--primary)" strokeWidth={2} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </GlassCard>
  );
}
