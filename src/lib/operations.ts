import { addDays } from '../utils/date';
import type { Visit } from '../types/journey';

export function series(rows: { date: string }[], end: string, length: number) {
  const counts = new Map<string, number>();
  for (const row of rows) counts.set(row.date, (counts.get(row.date) ?? 0) + 1);
  return Array.from({ length }, (_, i) => {
    const date = addDays(end, i - length + 1);
    return { date, current: counts.get(date) ?? 0, previous: counts.get(addDays(date, -length)) ?? 0 };
  });
}

export function receptionOrder(visits: Visit[]) {
  return visits
    .filter((v) => v.stage === 'Reception')
    .sort(
      (a, b) =>
        Number(b.priority === 'Urgent') - Number(a.priority === 'Urgent') ||
        (a.arrivedAt ?? Infinity) - (b.arrivedAt ?? Infinity) ||
        a.id.localeCompare(b.id),
    );
}

export function queueRows(visits: Visit[], now: number, minutes: number) {
  return receptionOrder(visits).map((visit, i) => ({
    visit,
    estimate: i * minutes,
    waited:
      visit.arrivedAt === undefined ? undefined : Math.max(0, Math.floor((now - visit.arrivedAt) / 60000)),
  }));
}

export function tokenFor(id: string) {
  let n = 0;
  for (const c of id) n = (31 * n + c.charCodeAt(0)) >>> 0;
  return 'Q-' + n.toString(36).toUpperCase().padStart(4, '0');
}

// Rank complete source sentences by shared terms. Return original text in order.
export function excerpts(text: string) {
  const sentences = text
    .trim()
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const terms = sentences.map((s) => new Set(s.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? []));
  const freq = new Map<string, number>();
  for (const row of terms) for (const word of row) freq.set(word, (freq.get(word) ?? 0) + 1);
  return sentences
    .map((text, i) => ({
      text,
      i,
      score: [...terms[i]].reduce((n, w) => n + (freq.get(w) ?? 1) - 1, 0) / Math.sqrt(1 + terms[i].size),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .sort((a, b) => a.i - b.i);
}
