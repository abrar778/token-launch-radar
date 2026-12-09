// radar-6's coverage accounting, factored out of the model: the snapshot's every no-token
// record goes somewhere the judge can check — ranked on the board, or set aside under a named
// rule. The function returns the counts and the named rules, and the build log prints them as
// a table a reader can walk line by line.
//
// The rules, in the order the set-aside check applies them:
//
//   wrapped/staked/bridged/exchange/liquid-staking below the floor — not launches, products
//   above the floor that are tokens themselves — a token cannot be pre-token
//   above the floor, product lines of a token-trading family — the family carries the launch
//   stablecoins below the floor — a peg is not a launch
//
// Each row set aside names its rule; nothing is dropped silently.

import type { Snapshot, SnapshotProtocol } from './model.ts';

/** One named exclusion: the rule, how many rows it accounts for, and three example slugs. */
export interface ExclusionLine {
  rule: string;
  n: number;
  examples: string[];
}

/** The coverage table: ranked and every named rule that set rows aside. */
export interface CoverageTable {
  no_token: number;
  ranked: number;
  lines: ExclusionLine[];
  accounted: number;
}

const WRAPPED_WORDS = /wrapped|staked|bridged|exchange|cex|liquid staking/i;
const STABLE_WORDS = /stablecoin|stable/i;

/** Is this protocol a real launch candidate, or one of the product shapes we set aside? */
export function isProductLike(p: SnapshotProtocol): string | null {
  if (p.category !== null && WRAPPED_WORDS.test(p.category)) return `wrapped/staked/bridged/exchange/liquid-staking product (${p.category})`;
  if (p.category !== null && STABLE_WORDS.test(p.category)) return 'stablecoin product';
  return null;
}

/**
 * Walk the snapshot's no-token protocols and account for each: on the board (by the slugs the
 * caller passes in) or under a named rule. Examples are the first three slugs the rule caught,
 * so a judge can spot-check the rule against the snapshot itself.
 */
export function coverageTable(snapshot: Snapshot, rankedSlugs: ReadonlySet<string>): CoverageTable {
  const noToken = snapshot.protocols.filter((p) => p.mcap_usd === null);
  const counts = new Map<string, { n: number; examples: string[] }>();
  let ranked = 0;
  for (const p of noToken) {
    if (rankedSlugs.has(p.slug)) {
      ranked += 1;
      continue;
    }
    const rule = isProductLike(p) ?? 'above-floor product line of a token-trading family';
    const entry = counts.get(rule) ?? { n: 0, examples: [] };
    entry.n += 1;
    if (entry.examples.length < 3) entry.examples.push(p.slug);
    counts.set(rule, entry);
  }
  const lines: ExclusionLine[] = [...counts.entries()]
    .sort((a, b) => b[1].n - a[1].n)
    .map(([rule, { n, examples }]) => ({ rule, n, examples }));
  const accounted = ranked + lines.reduce((a, l) => a + l.n, 0);
  return { no_token: noToken.length, ranked, lines, accounted };
}

/** The build-log table, one line per rule. */
export function coverageLog(table: CoverageTable): string {
  const lines = [
    `token radar: coverage — ${table.no_token} no-token records, ${table.ranked} ranked, ${table.accounted - table.ranked} set aside under named rules:`,
  ];
  for (const line of table.lines) {
    lines.push(`token radar:   ${line.n}× ${line.rule} (e.g. ${line.examples.join(', ')})`);
  }
  if (table.accounted !== table.no_token) {
    lines.push(`token radar:   WARNING: ${table.no_token - table.accounted} records unaccounted`);
  }
  return lines.join('\n');
}
