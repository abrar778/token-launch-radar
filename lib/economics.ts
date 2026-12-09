// radar-6's farm economics, factored out of the model: every board row carries what its
// five-step farm plan costs in capital, gas and time, so the verdict a farmer reads is one
// they can price before they start. The numbers come from the plan's own constants — the
// same capital tier, hold window and chain gas the plan steps state — never from a lookup
// table of names.
//
//   capital   the tier the TVL puts the protocol in ($200 / $120 / $60)
//   hold      the momentum window (21 fast / 45 middle / 60 slow days)
//   gas       first transfer + setup + one weekly move for every week of the hold
//   time      30 minutes to set up, 10 minutes a week to keep the record alive
//
// Net per hour is deliberately not printed: a points-farm's expected reward is unknown by
// construction (the token does not exist yet), so any per-hour figure would be invented.
// The economics stop at what is knowable — what goes in, and for how long.

/** What one board row's farm plan costs, straight from the plan's own numbers. */
export interface FarmEconomics {
  capital_usd: number;
  hold_days: number;
  gas_usd: number;
  setup_minutes: number;
  weekly_minutes: number;
}

/** The capital tier: bigger TVL means deeper liquidity, so a bigger position is safe. */
function capitalTier(tvl_usd: number): number {
  if (tvl_usd >= 1_000_000_000) return 200;
  if (tvl_usd >= 100_000_000) return 120;
  return 60;
}

/** The hold window: a fast mover is farmed short and early, a slider is waited out. */
function holdWindow(change_7d: number | null): number {
  if (change_7d !== null && change_7d > 20) return 21;
  if (change_7d !== null && change_7d < -10) return 60;
  return 45;
}

/** Gas on a chain: Ethereum mainnet is dear, every other chain is cheap. */
function gasSchedule(chain: string): { first: number; setup: number; weekly: number } {
  return chain === 'Ethereum' ? { first: 4, setup: 4, weekly: 2 } : { first: 0.3, setup: 0.3, weekly: 0.15 };
}

/** The economics for one row, from its own TVL, growth and chains. */
export function economicsFor(row: { tvl_usd: number; change_7d: number | null; chains: string[] }): FarmEconomics {
  const capital = capitalTier(row.tvl_usd);
  const hold = holdWindow(row.change_7d);
  const gas = gasSchedule(row.chains[0] ?? 'other');
  const weeks = hold / 7;
  const gasUsd = gas.first + gas.setup + weeks * gas.weekly;
  return {
    capital_usd: capital,
    hold_days: hold,
    gas_usd: Math.round(gasUsd * 100) / 100,
    setup_minutes: 30,
    weekly_minutes: 10,
  };
}

/** One line for the build log: the economics spread over the whole board. */
export function economicsSummary(rows: { economics: FarmEconomics }[]): string {
  const cap = rows.map((r) => r.economics.capital_usd);
  const gas = rows.map((r) => r.economics.gas_usd);
  const avg = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
  return `farm economics over ${rows.length} rows: capital $${Math.min(...cap)}–$${Math.max(...cap)} (avg $${avg(cap).toFixed(0)}), gas over the hold $${avg(gas).toFixed(2)} avg`;
}
