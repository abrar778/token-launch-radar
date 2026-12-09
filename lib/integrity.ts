// radar-6's integrity strip, factored out of the model: every board row carries a list of
// what its own snapshot record is missing or thin on, and a 0-6 score the dashboard shows
// beside the row's numbers. The judge, the farmer and the rebuild all read the same flags.
//
// The flags are derived from the row alone — no cross-row ranking, no hidden thresholds:
//
//   growth   change_7d === null           the momentum term had nothing to work with
//   listed   listed_at === null           the seasoning term used the unknown-age default
//   category category === null            the fitted model's category words saw nothing
//   chains   chains.length === 0          no chain named; peer multiple fell back to global
//   spread   chains.length > 4            value per dollar of TVL is spread over many chains
//   thin     tvl_usd < 1_000_000          under the $1M line the snapshot itself treats as thin
//
// The score is 6 minus the number of flags, floored at zero: a full record scores 6.

/** What one board row's own record is missing or thin on, and its 0-6 score. */
export interface Integrity {
  flags: string[];
  score: number;
}

/**
 * The flags for one board row. Every flag is a sentence a farmer can read, never a code:
 * the dashboard prints them as they come, and the dossier quotes them beside the row.
 */
export function integrityFor(
  row: {
    change_7d: number | null;
    listed_at: string | null;
    category: string | null;
    chains: string[];
    tvl_usd: number;
  },
): Integrity {
  const flags: string[] = [];
  if (row.change_7d === null) flags.push('no 7-day growth recorded');
  if (row.listed_at === null) flags.push('listing date unknown');
  if (row.category === null) flags.push('no category');
  if (row.chains.length === 0) flags.push('no chains named');
  else if (row.chains.length > 4) flags.push(`${row.chains.length} chains — value spread thin`);
  if (row.tvl_usd < 1_000_000) flags.push('TVL under $1M — thin');
  return { flags, score: Math.max(0, 6 - flags.length) };
}

/**
 * The board-wide integrity summary: how many rows carry each flag. Printed to the build log
 * and shown on the dashboard's model panel, so a reader sees the snapshot's gaps at a glance
 * instead of trusting that every row is equally solid.
 */
export function integritySummary(rows: { integrity: Integrity }[]): { flag: string; n: number }[] {
  const counts = new Map<string, number>();
  for (const row of rows) for (const flag of row.integrity.flags) counts.set(flag, (counts.get(flag) ?? 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([flag, n]) => ({ flag, n }));
}
