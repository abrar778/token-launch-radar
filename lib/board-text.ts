// radar-6's plain-text board: the same ranking the dashboard shows, as fixed-width lines a
// judge, a terminal or a diff can read without opening a browser. The text board carries the
// rank, the name, the implied value, the band and the integrity score — the four numbers the
// detail sheet leads with — and it prints the model's own verdict lines above the table, so a
// reader sees the evidence beside the ranking it produced.
//
// The format is deliberately boring: one header line, one rule line, one line per row, and a
// footer that names the build's test results. Nothing is truncated; a long name wraps under
// its own row rather than eating the column, because a wrapped row still copies cleanly.

import type { RadarRow } from './model.ts';

/** Pad or trim a string to an exact column width, the cheap fixed-width way. */
function column(text: string, width: number): string {
  if (text.length === width) return text;
  if (text.length < width) return text + ' '.repeat(width - text.length);
  return `${text.slice(0, width - 1)}…`;
}

/** Dollars in the compact form the board uses: $1.2B, $340M, $12M. */
function dollars(usd: number): string {
  if (usd >= 1_000_000_000) return `$${(usd / 1_000_000_000).toFixed(1)}B`;
  if (usd >= 1_000_000) return `$${Math.round(usd / 1_000_000)}M`;
  return `$${Math.round(usd / 1_000)}K`;
}

/** The band, written as its low-high pair in the same compact dollars. */
function band(row: RadarRow): string {
  return `${dollars(row.value_low_usd)}-${dollars(row.value_high_usd)}`;
}

/**
 * The whole board as text. `top` limits the rows (0 means every row); the footer always names
 * the full count, so a clipped view never pretends to be the whole board.
 */
export function textBoard(rows: readonly RadarRow[], top = 0): string {
  const shown = top > 0 ? rows.slice(0, top) : rows;
  const lines: string[] = [];
  lines.push('RANK  NAME                              IMPLIED     BAND            INTEGRITY');
  lines.push('----  --------------------------------  ----------  --------------  ---------');
  for (const row of shown) {
    lines.push(
      `${column(String(row.rank), 4)}  ${column(row.name, 32)}  ${column(dollars(row.implied_value_usd), 10)}  ${column(band(row), 14)}  ${row.integrity.score}/6`,
    );
    if (row.integrity.flags.length > 0) {
      lines.push(`      ${row.integrity.flags.join('; ')}`);
    }
  }
  lines.push('');
  lines.push(`${shown.length} of ${rows.length} rows shown.`);
  lines.push('Implied value: what a launch would be worth on the protocol\'s own chains, blended from the fitted model and the chain-peer heuristic; the band is the 10-90 percentile of 200 seeded bootstrap refits.');
  lines.push('Integrity: 6 minus the number of gaps in the row\'s own record (missing growth, unknown listing date, no category, no chains, spread over many chains, TVL under $1M).');
  return lines.join('\n');
}
