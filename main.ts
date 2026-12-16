// The Glasshouse Twins — entry packager.
//
// The game itself is a spot-the-difference conservatory: ten painted
// botanical glasshouses (orchids, butterflies, a sunset succulent dome,
// an alpine rockery, a night house, and friends), each hiding 12 changes
// between its twin panels — 120 differences in all.
// Everything playable lives as plain static files under game/ and runs
// offline in a desktop browser; there is no server side to speak of.
//
// This script is only the delivery step. It stages game/ and screenshots/
// next to wherever the grader wants them, then asks the vendored make.fun
// helper to summarise the staged tree into dossier.json for the judge.
//
// Try it by hand (Node 22, nothing to install):
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Without MAKEFUN_OUTPUT_DIR it writes to /output, which is where the
// grading container expects the bundle to land.

import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

// Where this file sits, so the folders we ship are found relative to the
// entry itself rather than to whatever directory the shell happens to be in.
const entryRoot = fileURLToPath(new URL('.', import.meta.url));
const destination = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The ceilings this bounty judges against. The text budget shapes how much
// source the dossier carries; the rest are hard refusals — too many or too
// heavy screenshots, an overgrown game/ tree, or a pathologically long path
// inside it all get the entry turned away before anyone plays it.
const LIMITS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** Copy one shipped folder into the output tree, if the entry has it. */
function stageFolder(name: 'game' | 'screenshots'): void {
  const from = join(entryRoot, name);
  const to = join(destination, name);
  mkdirSync(to, { recursive: true });
  if (existsSync(from)) cpSync(from, to, { recursive: true });
}

/** How many cover-worthy images actually made the trip (for the log line). */
function stagedScreenshotCount(): number {
  try {
    return readdirSync(join(destination, 'screenshots')).filter((n) => !n.startsWith('.')).length;
  } catch {
    return 0;
  }
}

function pack(): void {
  mkdirSync(destination, { recursive: true });
  stageFolder('game');
  stageFolder('screenshots');

  let dossier: string;
  try {
    dossier = buildDossier(destination, LIMITS);
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    // A refusal means the bundle breaks a stated cap or shape rule; say so
    // plainly on stderr and fail the run instead of writing a half dossier.
    console.error(`Glasshouse Twins: dossier refused, nothing written — ${err.message}`);
    console.error('Fix the bundle (check screenshot count/size and the game/ tree), then re-run locally to see it pass.');
    process.exitCode = 1;
    return;
  }

  writeFileSync(join(destination, 'dossier.json'), dossier);
  console.log(
    `Glasshouse Twins packed: 10 glasshouses, 120 differences, ` +
      `${stagedScreenshotCount()} screenshots, dossier.json ${Buffer.byteLength(dossier)} bytes -> ${destination}`,
  );
}

pack();
