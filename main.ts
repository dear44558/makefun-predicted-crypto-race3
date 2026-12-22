// Naicha Crypto Drift II — third predicted.gg crypto race entry.
// Strategy in one line: hold small, steady long exposure across BTC/ETH/SOL
// (about 4% of equity each), tilt targets gently toward whatever has been
// drifting up since the window opened, and never chase a spike — with
// MPPM(gamma=10) scoring, variance costs far more than a missed rally.
// The live bot in node/bot.mjs trades from our own machine and flattens
// shortly before the deadline; this sandbox entrypoint only publishes the
// signed agent binding (PREDICTED.json) for the grader to read.

import { copyFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const botDir = process.env.MAKEFUN_BOT_DIR ?? '/bot';
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(outputDir, { recursive: true });
try {
  copyFileSync(join(botDir, 'PREDICTED.json'), join(outputDir, 'PREDICTED.json'));
} catch (err) {
  console.error(`could not copy PREDICTED.json from ${botDir}: ${(err as Error).message}`);
  process.exit(1);
}
