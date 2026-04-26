#!/usr/bin/env node

import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

// Vite 5 with type:module outputs .umd.cjs; fall back to .umd.js for compatibility
const PLAYER_BUNDLE = fs.existsSync('./packages/player/dist/ascii-player.umd.cjs')
  ? './packages/player/dist/ascii-player.umd.cjs'
  : './packages/player/dist/ascii-player.umd.js';
const BUDGET_KB = 200;

if (!fs.existsSync(PLAYER_BUNDLE)) {
  console.error(`Error: ${PLAYER_BUNDLE} not found. Run 'pnpm build' first.`);
  process.exit(1);
}

const fileSize = fs.statSync(PLAYER_BUNDLE).size;
const gzipped = zlib.gzipSync(fs.readFileSync(PLAYER_BUNDLE)).length;
const gzippedKb = (gzipped / 1024).toFixed(2);

console.log(`\nBundle size check for @gv/player:`);
console.log(`  Uncompressed: ${(fileSize / 1024).toFixed(2)} KB`);
console.log(`  Gzipped: ${gzippedKb} KB (budget: ${BUDGET_KB} KB)`);

if (gzipped > BUDGET_KB * 1024) {
  console.error(`\n✗ FAILED: Bundle exceeds ${BUDGET_KB} KB budget!`);
  process.exit(1);
} else {
  const remaining = BUDGET_KB - parseFloat(gzippedKb);
  console.log(`✓ PASSED: ${remaining.toFixed(2)} KB remaining`);
  process.exit(0);
}
