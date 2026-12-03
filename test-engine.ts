import { evaluateSpin, generateForcedGrid, generateRandomGrid } from './src/engine/evaluator';
import { PAYLINES } from './src/engine/paylines';
import { calculateProgression } from './src/engine/progression';
import { getGame, getAllGames } from './src/games/gameRegistry';
import { quotaManager, normalizeQuotaState } from './src/engine/quotaSystem';
import { normalizeGameStats, isSavedGrid } from './src/utils/playerState';
import { storage } from './src/utils/storage';
import assert from 'node:assert/strict';
import { parseBackup } from './src/utils/saveBackup';

console.log('--- SLOTY ENGINE & MATH REGRESSION SUITE (self-measured — not a certification) ---');

// 1. Payline verification
console.log(`Checking paylines: ${PAYLINES.length} defined.`);
if (PAYLINES.length !== 40) throw new Error(`Expected exactly 40 paylines, found ${PAYLINES.length}`);
PAYLINES.forEach((line, idx) => {
  if (line.length !== 5) throw new Error(`Payline ${idx} length is not 5`);
  line.forEach((row) => {
    if (row < 0 || row > 3) throw new Error(`Invalid row index ${row} in payline ${idx}`);
  });
});
console.log('✓ All 40 Paylines valid (5 reels x 4 rows).');

// 2. Forced Scenarios Verification
console.log('Checking forced outcome generators:');

// Test 5 Wilds
const fiveWildsGrid = generateForcedGrid('FIVE_WILDS');
const wildsResult = evaluateSpin(fiveWildsGrid, 200, 40);
console.log(`- 5 Wilds payout: ${wildsResult.totalPayout} (WinTier: ${wildsResult.winTier})`);
if (wildsResult.winTier !== 'EPIC_JACKPOT') throw new Error('Expected 5 Wilds to trigger EPIC_JACKPOT');
if (wildsResult.winningLines.length === 0) throw new Error('Expected winning lines for 5 Wilds');

// Test 5 Diamonds
const fiveDiamondsGrid = generateForcedGrid('FIVE_DIAMONDS');
const diamondsResult = evaluateSpin(fiveDiamondsGrid, 200, 40);
console.log(`- 5 Diamonds payout: ${diamondsResult.totalPayout} (WinTier: ${diamondsResult.winTier})`);
if (diamondsResult.winTier !== 'BIG_WIN' && diamondsResult.winTier !== 'MEGA_WIN' && diamondsResult.winTier !== 'EPIC_JACKPOT') {
  throw new Error('Expected 5 Diamonds to trigger at least BIG_WIN');
}

// Test Free Spins
const freeSpinsGrid = generateForcedGrid('FREE_SPINS');
const freeSpinsResult = evaluateSpin(freeSpinsGrid, 200, 40);
console.log(`- Free Spins triggered: ${freeSpinsResult.isFreeSpinsTriggered} (Scatters: ${freeSpinsResult.scatterCount})`);
if (!freeSpinsResult.isFreeSpinsTriggered) throw new Error('Expected Free Spins to be triggered');
if (freeSpinsResult.scatterCount < 3) throw new Error('Expected 3+ Scatters');

// Test Hold & Spin
const holdAndSpinGrid = generateForcedGrid('HOLD_AND_SPIN');
const holdAndSpinResult = evaluateSpin(holdAndSpinGrid, 200, 40);
console.log(`- Hold & Spin triggered: ${holdAndSpinResult.isHoldAndSpinTriggered} (Coins: ${holdAndSpinResult.coinCount})`);
if (!holdAndSpinResult.isHoldAndSpinTriggered) throw new Error('Expected Hold & Spin to be triggered');
if (holdAndSpinResult.coinCount < 6) throw new Error('Expected 6+ Coins');

// Test Near Miss
const nearMissGrid = generateForcedGrid('NEAR_MISS');
const nearMissResult = evaluateSpin(nearMissGrid, 200, 40);
console.log(`- Near Miss scatters: ${nearMissResult.scatterCount}`);
if (nearMissResult.scatterCount !== 2) throw new Error('Expected exactly 2 Scatters for Near Miss');
if (nearMissResult.isFreeSpinsTriggered) throw new Error('Near miss should not trigger free spins');

// Test No Win
const noWinGrid = generateForcedGrid('NO_WIN');
const noWinResult = evaluateSpin(noWinGrid, 200, 40);
console.log(`- No Win payout: ${noWinResult.totalPayout} (WinTier: ${noWinResult.winTier})`);
if (noWinResult.totalPayout !== 0) throw new Error('Expected 0 payout for NO_WIN scenario');
if (noWinResult.winTier !== 'NONE') throw new Error('Expected NONE winTier');

// 3. Progression calculations
console.log('Checking VIP XP progression:');
const p1 = calculateProgression(0);
console.log(`- Level at 0 XP: ${p1.level}, Max Bet: ${p1.maxBet}`);
if (p1.level !== 1) throw new Error('Level should start at 1');

const p2 = calculateProgression(15000);
console.log(`- Level at 15,000 XP: ${p2.level}, Max Bet: ${p2.maxBet}`);
if (p2.level <= 1) throw new Error('XP should have leveled up player');
// 4. Monte Carlo regression checks for all games
//
// These are REGRESSION BOUNDS for SLOTY's own free-play math model, set from
// this suite's own repeated measurements — not a certification and not an
// external standard. (The previous suite printed an "Oregon VLT Standard:
// 92.0% - 96.0%" next to every game but only asserted 88-100%, and never
// asserted hit frequency at all: Timberland measured 98.07% RTP and Pixel
// Arcade a 49.92% hit rate and both "passed".)
//
// Bonus EV is MODELED, not simulated:
//   free spins  = trigger rate x definition award x definition multiplier x base RTP
//   hold & spin = trigger rate x 28x total bet average award (a modeling
//                 assumption carried over from the original suite, stated openly)
// Bounds sit wider than observed run-to-run variance at 100,000 spins. If a
// change moves a game's math on purpose, re-measure and update the bounds
// and the measured-range comment together.
const REGRESSION_BOUNDS: Record<string, { rtp: [number, number]; hit: [number, number]; freeSpins1In: [number, number]; holdSpin1In: [number, number] }> = {
  // Measured at 100k spins (3 runs, 2026-11-03): Vault RTP 93.1-96.3 / hit ~33.6-34.0,
  // Timber RTP 93.0-96.4 / hit ~26.2-26.3, Pixel RTP 90.9-91.3 / hit ~50.2-50.4,
  // PS2 RTP 91.3-93.2 / hit ~48.4-48.7.
  'vault-24k': { rtp: [88, 104], hit: [28, 40], freeSpins1In: [105, 180], holdSpin1In: [120, 260] },
  'timber-critters': { rtp: [88, 104], hit: [20, 33], freeSpins1In: [110, 185], holdSpin1In: [120, 250] },
  'pixel-arcade': { rtp: [84, 100], hit: [43, 57], freeSpins1In: [105, 180], holdSpin1In: [125, 250] },
  'ps2-legends': { rtp: [86, 102], hit: [42, 56], freeSpins1In: [110, 185], holdSpin1In: [125, 250] },
};

const games = ['vault-24k', 'timber-critters', 'pixel-arcade', 'ps2-legends'] as const;

for (const gameId of games) {
  const game = getGame(gameId);
  const bounds = REGRESSION_BOUNDS[gameId];
  const spins = 100000;
  // Bet must be an exact multiple of the line count: evaluateSpin derives the
  // line bet with Math.floor(totalBet / lines), so a non-multiple bet would
  // silently distort the measured RTP. 5 per line mirrors the original suite.
  const totalBet = game.defaultLines * 5;
  let totalWagered = 0;
  let baseWon = 0;
  let hitCount = 0;
  let freeSpinsCount = 0;
  let holdAndSpinCount = 0;

  for (let i = 0; i < spins; i++) {
    const grid = generateRandomGrid(game);
    const res = evaluateSpin(grid, totalBet, game.defaultLines, 1, game);
    totalWagered += totalBet;
    baseWon += res.totalPayout;
    if (res.totalPayout > 0) hitCount++;
    if (res.isFreeSpinsTriggered) freeSpinsCount++;
    if (res.isHoldAndSpinTriggered) holdAndSpinCount++;
  }

  const baseRtp = (baseWon / totalWagered) * 100;
  const fsEv = freeSpinsCount > 0 ? (game.freeSpinsAward * game.freeSpinsMultiplier * (baseRtp / 100) * freeSpinsCount) / spins * 100 : 0;
  const hsEv = holdAndSpinCount > 0 ? (28 * holdAndSpinCount) / spins * 100 : 0;
  const totalRtp = baseRtp + fsEv + hsEv;
  const hitRate = (hitCount / spins) * 100;
  const fs1In = Math.round(spins / (freeSpinsCount || 1));
  const hs1In = Math.round(spins / (holdAndSpinCount || 1));

  console.log(`\nMeasuring ${game.name} (${spins.toLocaleString()} spins, free spins ${game.freeSpinsAward} @ ${game.freeSpinsMultiplier}X)...`);
  console.log(`- Base Game RTP: ${baseRtp.toFixed(2)}%`);
  console.log(`- Free Spins EV (modeled): ${fsEv.toFixed(2)}%`);
  console.log(`- Hold & Spin EV (modeled): ${hsEv.toFixed(2)}%`);
  console.log(`- Total Estimated RTP: ${totalRtp.toFixed(2)}% (regression bound: ${bounds.rtp[0]}% - ${bounds.rtp[1]}%)`);
  console.log(`- Hit Frequency: ${hitRate.toFixed(2)}% (regression bound: ${bounds.hit[0]}% - ${bounds.hit[1]}%)`);
  console.log(`- Free Spins Trigger: 1 in ${fs1In} spins (regression bound: 1 in ${bounds.freeSpins1In[0]} - ${bounds.freeSpins1In[1]})`);
  console.log(`- Hold & Spin Trigger: 1 in ${hs1In} spins (regression bound: 1 in ${bounds.holdSpin1In[0]} - ${bounds.holdSpin1In[1]})`);

  if (totalRtp < bounds.rtp[0] || totalRtp > bounds.rtp[1]) {
    throw new Error(`Estimated RTP ${totalRtp.toFixed(2)}% outside regression bound for ${game.name}`);
  }
  if (hitRate < bounds.hit[0] || hitRate > bounds.hit[1]) {
    throw new Error(`Hit frequency ${hitRate.toFixed(2)}% outside regression bound for ${game.name}`);
  }
  if (fs1In < bounds.freeSpins1In[0] || fs1In > bounds.freeSpins1In[1]) {
    throw new Error(`Free spins trigger 1 in ${fs1In} outside regression bound for ${game.name}`);
  }
  if (hs1In < bounds.holdSpin1In[0] || hs1In > bounds.holdSpin1In[1]) {
    throw new Error(`Hold & Spin trigger 1 in ${hs1In} outside regression bound for ${game.name}`);
  }
  console.log(`✓ ${game.name} within its measured regression bounds`);
}

// 4. Per-game structural invariants, trigger checks, Lucky Nudge invariant & progression monotonicity
console.log('\nChecking per-game grid, trigger, nudge & progression invariants across all 4 games:');
for (const gameId of games) {
  const def = getGame(gameId);

  const sampleGrid = generateRandomGrid(def);
  if (sampleGrid.length !== def.reels || sampleGrid.some((col) => col.length !== def.rows)) {
    throw new Error(`Invalid grid dimensions for ${def.id}: expected ${def.reels}x${def.rows}`);
  }

  if (def.paylines.length < def.defaultLines) {
    throw new Error(`${def.id} has fewer paylines (${def.paylines.length}) than defaultLines (${def.defaultLines})`);
  }
  def.paylines.forEach((line, lineIdx) => {
    if (line.length !== def.reels) {
      throw new Error(`${def.id} payline ${lineIdx} has length ${line.length}, expected ${def.reels}`);
    }
    if (line.some((r) => r < 0 || r >= def.rows)) {
      throw new Error(`${def.id} payline ${lineIdx} has out-of-range row index for rows=${def.rows}`);
    }
  });

  if (!def.availableLines.includes(def.defaultLines)) {
    throw new Error(`${def.id} defaultLines (${def.defaultLines}) missing from availableLines`);
  }
  for (let i = 1; i < def.betSteps.length; i++) {
    if (def.betSteps[i] <= def.betSteps[i - 1]) {
      throw new Error(`${def.id} betSteps are not strictly ascending`);
    }
  }

  const safeSymbols = Object.values(def.symbols).filter(
    (s) => s.id !== def.wildId && s.id !== def.scatterId && s.id !== def.coinId
  );
  if (safeSymbols.length < 3) {
    throw new Error(`Expected at least 3 non-special symbols for ${def.id}`);
  }
  const makeFilledGrid = () =>
    Array.from({ length: def.reels }, (_, c) =>
      Array(def.rows).fill(safeSymbols[c % 3].id)
    );

  const betTotal = def.defaultLines * (def.betSteps[0] || 1);

  // Near-miss -> Lucky Nudge Scatter Trigger & Payout Invariant
  const nearScatterGrid = makeFilledGrid();
  nearScatterGrid[0][0] = def.scatterId;
  nearScatterGrid[1][0] = def.scatterId;
  const nearEval = evaluateSpin(nearScatterGrid, betTotal, def.defaultLines, 1, def);
  if (nearEval.scatterCount !== 2 || nearEval.isFreeSpinsTriggered) {
    throw new Error(`${def.id} 2-scatter near-miss failed check`);
  }

  const nudgedScatterGrid = nearScatterGrid.map((col, idx) =>
    idx === 2 ? [def.scatterId, ...col.slice(1)] : [...col]
  );
  const nudgedEval = evaluateSpin(nudgedScatterGrid, betTotal, def.defaultLines, 1, def);
  if (nudgedEval.scatterCount !== 3 || !nudgedEval.isFreeSpinsTriggered) {
    throw new Error(`${def.id} 3-scatter Lucky Nudge failed to trigger free spins`);
  }
  if (nudgedEval.totalPayout < nearEval.totalPayout) {
    throw new Error(`${def.id} Lucky Nudge payout invariant violated (${nudgedEval.totalPayout} < ${nearEval.totalPayout})`);
  }

  const multEval = evaluateSpin(
    nudgedScatterGrid,
    betTotal,
    def.defaultLines,
    def.freeSpinsMultiplier,
    def
  );
  if (multEval.totalPayout < nudgedEval.totalPayout) {
    throw new Error(`${def.id} free spins multiplier failed payout monotonicity`);
  }

  // 6-Coin Hold & Spin Trigger check
  const coinGrid = makeFilledGrid();
  let placedCoins = 0;
  for (let c = 0; c < def.reels && placedCoins < 6; c++) {
    for (let r = 0; r < def.rows && placedCoins < 6; r++) {
      coinGrid[c][r] = def.coinId;
      placedCoins++;
    }
  }
  const coinEval = evaluateSpin(coinGrid, betTotal, def.defaultLines, 1, def);
  if (coinEval.coinCount !== 6 || !coinEval.isHoldAndSpinTriggered) {
    throw new Error(`${def.id} 6-coin Hold & Spin trigger check failed`);
  }
  console.log(`✓ ${def.id}: ${def.reels}x${def.rows} grid, ${def.paylines.length} paylines, Scatter/Coin triggers & Lucky Nudge invariants OK`);
}

// Progression maxBet monotonicity
const xpSamples = [0, 100, 500, 1000, 5000, 15000, 50000, 150000, 500000, 1500000];
let prevProg = calculateProgression(xpSamples[0]);
if (prevProg.maxBet <= 0) {
  throw new Error(`Expected initial maxBet > 0, got ${prevProg.maxBet}`);
}
for (let i = 1; i < xpSamples.length; i++) {
  const curr = calculateProgression(xpSamples[i]);
  if (curr.level < prevProg.level || curr.maxBet < prevProg.maxBet) {
    throw new Error(
      `Progression monotonicity violated at XP=${xpSamples[i]}: lvl ${prevProg.level}->${curr.level}, maxBet ${prevProg.maxBet}->${curr.maxBet}`
    );
  }
  prevProg = curr;
}
console.log(`✓ Progression maxBet monotonically non-decreasing (level 1..${prevProg.level}, up to maxBet=${prevProg.maxBet})`);


// Saved data and quota regression checks (deterministic).
assert.equal(storage.getNumber.call({ ...storage, getItem: () => 'Infinity' }, 'test', 7), 7);
assert.equal(storage.getNumber.call({ ...storage, getItem: () => ' ' }, 'test', 7), 7);
assert.equal(storage.getBoolean.call({ ...storage, getItem: () => 'invalid' }, 'test', true), true);
assert.deepEqual(normalizeGameStats({ totalSpins: 12, totalWon: -1, biggestWin: 'bad' }), {
  totalSpins: 12, totalWagered: 0, totalWon: 0, biggestWin: 0,
  freeSpinsPlayed: 0, holdAndSpinsPlayed: 0,
});
assert.equal(calculateProgression(Infinity).level, 1);
for (const def of getAllGames()) {
  const valid = generateRandomGrid(def);
  assert.equal(isSavedGrid(valid, def), true);
  assert.equal(isSavedGrid({ length: def.reels }, def), false);
  assert.equal(isSavedGrid(Array.from({ length: def.reels }, () => null), def), false);
  const invalid = valid.map(col => [...col]);
  invalid[0][0] = 'not-a-real-symbol' as typeof invalid[0][0];
  assert.equal(isSavedGrid(invalid, def), false);

  const tiers = quotaManager.getTiers(def.id);
  assert.deepEqual(normalizeQuotaState(null, tiers), {
    currentPoints: 0, currentTierIndex: 0, totalCompletedCycles: 0,
  });
  assert.equal(normalizeQuotaState({ currentTierIndex: 999 }, tiers).currentTierIndex, tiers.length - 1);
  const awarded: number[] = [];
  for (let spin = 0; spin < 10000 && awarded.length < tiers.length; spin++) {
    const result = quotaManager.addSpinProgress(def.id, 100, 0);
    if (result.unlockedTier) awarded.push(result.rewardCoins);
  }
  assert.deepEqual(awarded, tiers.map(tier => tier.coinReward));
  for (let spin = 0; spin < 10; spin++) {
    assert.deepEqual(quotaManager.addSpinProgress(def.id, 100, 0), { unlockedTier: null, rewardCoins: 0 });
  }
  assert.equal(quotaManager.getState(def.id).totalCompletedCycles, 1);
}
console.log('✓ Saved-state validation and one-time quota completion checks passed.');

const makeBackup = (data: unknown) => JSON.stringify({ format: 'SLOTY', version: 1, data });
assert.deepEqual(parseBackup(makeBackup({ sloty_balance: '250', sloty_graphics: 'low', unrelated: 'ignore' })), { sloty_balance: '250', sloty_graphics: 'low' });
assert.throws(() => parseBackup(makeBackup({ sloty_balance: 'Infinity' })));
assert.throws(() => parseBackup(makeBackup({ sloty_haptics: 'maybe' })));
assert.throws(() => parseBackup(makeBackup({ sloty_graphics: 'unknown' })));
assert.throws(() => parseBackup(makeBackup({ sloty_active_game: 'unknown' })));
assert.throws(() => parseBackup(makeBackup({ sloty_stats: 'null' })));
assert.throws(() => parseBackup(makeBackup({ unrelated: 'ignore' })));
assert.throws(() => parseBackup(JSON.stringify({ format: 'SLOTY', version: 2, data: { sloty_balance: '250' } })));
console.log('✓ Portable save validation checks passed.');
console.log('\n✓ ALL ENGINE & MATH REGRESSION CHECKS PASSED (regression guards for SLOTY\'s own model — not a certification)');
