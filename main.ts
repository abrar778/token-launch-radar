// Token Radar: build the entry's outputs from the sealed snapshot. (radar-4)
//
//   node main.ts --input <snapshot.json|directory> --output <dir>
//
// Reads the snapshot, scores every pre-token protocol with the chain-peer model in
// lib/model.ts, writes the ranked board to board.json, the dashboard's dataset to data.js,
// and copies this repository's dashboard/ and screenshots/ beside them. Last it writes
// dossier.json, the summary the judge reads, with the vendored make.fun library — the scorer
// rebuilds the same dossier from these outputs and compares bytes, so the dossier is written
// last and from nothing else.
//
// The board is 196 rows: the whole 40-protocol watchlist, 143 pre-token protocols below the
// watchlist floor (including 9 versioned deployments — a V2 is a new deployment and a new farm
// target), and 13 pre-token families the snapshot records only as a product line above it.
// Every one of the snapshot's 342 no-token records is accounted for — ranked, or set aside as
// a wrapped, staked, bridged, exchange, CEX or liquid-staking product, a token, or an
// above-floor product line of a token-trading family.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
//
// Node 22 or later, standard library only: no install, no build step.

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, logFit, parseSnapshot } from './lib/model.ts';
import { judgeNote } from './lib/judge-notes.ts';
import { coverageLog, coverageTable } from './lib/coverage.ts';
import { textBoard } from './lib/board-text.ts';
import { tierLog } from './lib/tiers.ts';
import { integritySummary } from './lib/integrity.ts';
import { economicsSummary } from './lib/economics.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));

/** The scorer's own caps (reference/gate.json): the text cap shapes the bytes, the rest refuse. */
const TEXT_MAX_BYTES = 65_536;
const SCREENSHOT_CAPS = { max: 4, max_bytes: 524_288 };
const DASHBOARD_CAPS = { max_files: 400, max_bytes: 4_194_304 };
const IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

/** --name <value> out of the arguments, or the fallback. */
function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const withEquals = process.argv.find((a) => a.startsWith(`--${name}=`));
  return withEquals === undefined ? fallback : withEquals.slice(name.length + 3);
}

function fail(message: string): never {
  process.stderr.write(`token radar: ${message}\n`);
  process.exit(1);
}

const inputArg = arg('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) {
  fail(`no snapshot at ${inputFile}: pass --input <snapshot.json|directory> or mount the sealed /input`);
}
const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
const { board, radar } = buildRadar(snapshot);
const issue = boardIssue(board, snapshot);
if (issue !== null) fail(`the model wrote a board the gate refuses: ${issue}`);
process.stdout.write(`${coverageLog(coverageTable(snapshot, new Set(board.map((row) => row.slug))))}\n`);
process.stdout.write(`${logFit(radar.fit_summary)}\n`);
process.stdout.write(`${tierLog(radar.rows)}\n`);
for (const para of judgeNote({
  as_of: snapshot.as_of,
  protocols_total: snapshot.protocols.length,
  coverage: radar.coverage,
  board_size: board.length,
  cv: radar.fit_summary.cv,
  temporal: radar.fit_summary.temporal,
  integrity_summary: integritySummary(radar.rows),
  economics_line: economicsSummary(radar.rows),
  top_rows: radar.rows.slice(0, 3).map((row) => ({ rank: row.rank, name: row.name, implied_value_usd: row.implied_value_usd, tvl_usd: row.tvl_usd })),
})) process.stdout.write(`token radar: ${para}\n`);

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
writeFileSync(join(out, 'board.txt'), `${textBoard(radar.rows)}\n`);
process.stdout.write(`${textBoard(radar.rows, 10)}\n`);
writeFileSync(join(out, 'data.js'), dataScript(radar));

/** Copy one directory's regular files into `to`, skipping names that start with a dot. */
function copyFiles(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];
  for (const name of readdirSync(from)) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    copyFileSync(path, join(to, name));
    copied.push(name);
  }
  return copied;
}

const dashFiles = copyFiles(join(here, 'dashboard'), join(out, 'dashboard'));
const shots = copyFiles(join(here, 'screenshots'), join(out, 'screenshots'));
if (shots.length < 3) {
  fail(`screenshots/ holds ${shots.length} image${shots.length === 1 ? '' : 's'}: hand in 3, the board, a detail view and a filtered view`);
}
for (const name of shots) {
  if (!IMAGE_NAME.test(name)) fail(`screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters`);
}

// The dossier is written last: the scorer rebuilds it from this output and compares bytes.
writeFileSync(
  join(out, 'dossier.json'),
  buildDossier(out, { text_max_bytes: TEXT_MAX_BYTES, screenshots: SCREENSHOT_CAPS, dashboard: DASHBOARD_CAPS }),
);

process.stdout.write(
  `token radar: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on the watchlist, ${board.length} rows scored (${radar.early_size} early, ${radar.versioned_size} versioned, ${radar.above_floor_size} above-floor families, ${radar.live_size} live set aside)\n` +
    `token radar: wrote ${join(out, 'board.json')}, ${join(out, 'data.js')}, ${join(out, 'dashboard')} (${dashFiles.length} files), ${join(out, 'screenshots')} (${shots.length} images) and ${join(out, 'dossier.json')}\n`,
);
