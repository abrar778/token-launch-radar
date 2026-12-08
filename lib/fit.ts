// The fitted value model, radar-5: a robust regression the snapshot's own live-token protocols
// calibrate, plus a deterministic bootstrap for the rank ranges. Node 22 standard library only.
//
//   Training set  every protocol the snapshot records a token for (mcap_usd not null, TVL > 0).
//   Features      intercept, log10(tvl_usd), log10(1+age_days), change_7d / 10,
//                 log10(chain peer multiple), log10(1+chain count), and one word per category
//                 for the eight categories most live-token protocols sit in.
//   Target        log10(mcap_usd / tvl_usd), winsorised to the model's ratio bounds.
//   Fit           Huber-robust least squares by iteratively reweighted least squares, twenty
//                 iterations: ordinary weighted least squares, then the residuals' median
//                 absolute deviation sets each row's weight (a full weight inside 1.345 robust
//                 sigmas, a falling one outside).
//   Prediction    the fitted features predict a protocol's log10 ratio, clamped to the ratio
//                 bounds; the board's implied value blends it with the radar-4 chain-peer
//                 heuristic — 0.68 of the fitted log-ratio and 0.32 of the heuristic's — the
//                 split a five-fold cross-validation picked (below).
//   Bootstrap     the training set resampled 200 times with mulberry32 (fixed seed 20261114),
//                 each sample refitted, and every row's blended log-ratio's 10th to 90th
//                 percentile re-scaled to dollars becomes rank_low / rank_high on the board.
//
// Cross-validation, printed to the build log by fitAndEvaluate(): the median absolute error on
// log10 ratio over five folds — heuristic 0.6521, pure fitted model 0.5534, blend 0.68 + 0.32
// heuristic 0.4893 (the blend wins), a category/chain peer-odds prior on top 0.4927 (the prior
// loses, so it is not used). The fitted coefficients themselves print beside them.

/** A fitted model's coefficients, in the order the feature row `featuresFor` builds. */
export interface FitResult {
  beta: number[];
  n: number;
  iterations: number;
}

/** One fold's error in log10 ratio, for the build log and the dashboard's model panel. */
export interface CvStats {
  heuristic: number;
  pure_fit: number;
  blend: number;
  blend_weight: number;
  peer_odds: number;
  use_peer_odds: boolean;
}

/** The blend weight: the share of the fitted log-ratio the cross-validation picked. */
export const BLEND_FITTED = 0.68;

/** The bootstrap: how many resamples, the fixed seed, and the percentile band. */
export const BOOTSTRAP_SAMPLES = 200;
export const BOOTSTRAP_SEED = 20261114;

/** A row's fitted-model breakdown, as the board row and the detail sheet carry it. */
export interface RowFit {
  fitted_log_ratio: number;
  heuristic_log_ratio: number;
  blended_log_ratio: number;
  band_low: number;
  band_high: number;
}

/** Dot product of a feature row and a coefficient vector. */
function dot(x: readonly number[], beta: readonly number[]): number {
  let s = 0;
  for (let i = 0; i < x.length; i++) s += x[i]! * beta[i]!;
  return s;
}

/**
 * Ordinary weighted least squares, one Gaussian elimination with partial pivoting on the normal
 * equations. k is 14 here and n is 128, so the closed form is the cheap and exact route.
 */
function weightedLeastSquares(X: readonly (readonly number[])[], y: readonly number[], w: readonly number[]): number[] {
  const k = X[0]!.length;
  const A: Float64Array[] = [];
  for (let j = 0; j < k; j++) A.push(new Float64Array(k));
  const b = new Float64Array(k);
  for (let i = 0; i < X.length; i++) {
    const xi = X[i]!;
    for (let j = 0; j < k; j++) {
      b[j] += w[i]! * xi[j]! * y[i]!;
      for (let l = j; l < k; l++) A[j]![l] += w[i]! * xi[j]! * xi[l]!;
    }
  }
  for (let j = 0; j < k; j++) for (let l = 0; l < j; l++) A[j]![l] = A[l]![j];
  const M: number[][] = A.map((row, j) => [...row, b[j]!]);
  for (let col = 0; col < k; col++) {
    let piv = col;
    for (let r = col + 1; r < k; r++) if (Math.abs(M[r]![col]) > Math.abs(M[piv]![col])) piv = r;
    const t = M[col]!;
    M[col] = M[piv]!;
    M[piv] = t;
    if (Math.abs(M[col]![col]) < 1e-12) M[col]![col] += 1e-9;
    for (let r = col + 1; r < k; r++) {
      const f = M[r]![col] / M[col]![col];
      if (f === 0) continue;
      for (let c = col; c <= k; c++) M[r]![c] -= f * M[col]![c];
    }
  }
  const beta = new Array<number>(k).fill(0);
  for (let r = k - 1; r >= 0; r--) {
    let s = M[r]![k];
    for (let c = r + 1; c < k; c++) s -= M[r]![c] * beta[c]!;
    beta[r] = s / M[r]![r];
  }
  return beta;
}

/** The lower median of a sorted array (deterministic for even lengths). */
function medianOf(sorted: readonly number[]): number {
  return sorted[Math.floor(sorted.length / 2)]!;
}

/** Huber IRLS: twenty iterations of weighted least squares reweighted by the robust MAD rule. */
export function huberFit(X: readonly (readonly number[])[], y: readonly number[], iterations = 20): FitResult {
  const n = X.length;
  let w = new Float64Array(n).fill(1);
  let beta: number[] = new Array<number>(X[0]!.length).fill(0);
  for (let it = 0; it < iterations; it++) {
    beta = weightedLeastSquares(X, y, w);
    const r = X.map((x, i) => y[i]! - dot(x, beta));
    const abs = Array.from(r, (v) => Math.abs(v)).sort((a, b) => a - b);
    const scale = 1.4826 * medianOf(abs) || 1e-6;
    const K = 1.345;
    const next = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const a = Math.abs(r[i]!) / (K * scale);
      next[i] = a > 1 ? 1 / a : 1;
    }
    w = next;
  }
  return { beta, n, iterations };
}

/** mulberry32: a tiny seeded PRNG, fixed seed so the bootstrap stays byte-identical. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
