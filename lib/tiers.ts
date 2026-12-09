// radar-6's tier report: how the board distributes across value tiers, so a judge can see at
// a glance whether the model produces a ranking or a pile-up. The tiers are fixed dollar
// bands over the implied launch value, and each tier reports how many rows land in it, the
// median TVL of those rows, and one example — enough to spot whether a tier is driven by a
// single outsized protocol or by a real spread of candidates.
//
// The tiers are chosen once, in this file, and never tuned per snapshot: $1M, $10M, $50M,
// $100M and $500M are the lines a launch's expected size is discussed in, so the report reads
// the same way for every build.

import type { RadarRow } from './model.ts';

/** One tier: its label, the rows inside it, and their median TVL. */
export interface Tier {
  label: string;
  n: number;
  median_tvl_usd: number;
  example: string;
}

/** The fixed tier bounds, low inclusive: $0-1M, $1-10M, $10-50M, $50-100M, $100-500M, $500M+. */
const TIERS: { label: string; low: number; high: number }[] = [
  { label: 'under $1M', low: 0, high: 1_000_000 },
  { label: '$1M-$10M', low: 1_000_000, high: 10_000_000 },
  { label: '$10M-$50M', low: 10_000_000, high: 50_000_000 },
  { label: '$50M-$100M', low: 50_000_000, high: 100_000_000 },
  { label: '$100M-$500M', low: 100_000_000, high: 500_000_000 },
  { label: '$500M and up', low: 500_000_000, high: Number.POSITIVE_INFINITY },
];

/** The median of a copied, sorted array (lower median for even lengths, like the model's own). */
function medianOf(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

/** The tier report over the whole board, low tiers first. */
export function tierReport(rows: readonly RadarRow[]): Tier[] {
  return TIERS.map((tier) => {
    const inside = rows.filter((row) => row.implied_value_usd >= tier.low && row.implied_value_usd < tier.high);
    return {
      label: tier.label,
      n: inside.length,
      median_tvl_usd: inside.length > 0 ? medianOf(inside.map((row) => row.tvl_usd)) : 0,
      example: inside.length > 0 ? (inside.find((row) => row.integrity.score >= 5) ?? inside[0]!).name : '—',
    };
  });
}

/** The build-log lines for the tier report: one line per tier, plus the pile-up warning. */
export function tierLog(rows: readonly RadarRow[]): string {
  const tiers = tierReport(rows);
  const lines = ['token radar: implied-value tiers across the board:'];
  for (const tier of tiers) {
    const med = tier.median_tvl_usd >= 1_000_000 ? `$${(tier.median_tvl_usd / 1e6).toFixed(0)}M` : `$${Math.round(tier.median_tvl_usd / 1e3)}K`;
    lines.push(`token radar:   ${tier.n} rows in ${tier.label} (median TVL ${tier.n > 0 ? med : '—'}, e.g. ${tier.example})`);
  }
  const top = tiers[tiers.length - 1]!;
  if (top.n > 0 && top.n <= 3) {
    lines.push(`token radar:   note: the top tier holds ${top.n} row(s) — the head of the board is thin, treat ranks there as provisional`);
  }
  return lines.join('\n');
}
