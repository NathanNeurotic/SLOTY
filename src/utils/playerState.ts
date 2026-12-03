import type { GameStats, SymbolGrid } from '../engine/types';
import type { GameDefinition } from '../games/types';

export function nonnegativeInteger(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? Math.min(Number.MAX_SAFE_INTEGER, Math.floor(value)) : fallback;
}

export function normalizeGameStats(value: unknown): GameStats {
  const stats = value !== null && typeof value === 'object' ? value as Partial<GameStats> : {};
  return {
    totalSpins: nonnegativeInteger(stats.totalSpins),
    totalWagered: nonnegativeInteger(stats.totalWagered),
    totalWon: nonnegativeInteger(stats.totalWon),
    biggestWin: nonnegativeInteger(stats.biggestWin),
    freeSpinsPlayed: nonnegativeInteger(stats.freeSpinsPlayed),
    holdAndSpinsPlayed: nonnegativeInteger(stats.holdAndSpinsPlayed),
  };
}

export function isSavedGrid(value: unknown, game: GameDefinition): value is SymbolGrid {
  return Array.isArray(value) && value.length === game.reels &&
    value.every((col: unknown) => Array.isArray(col) && col.length === game.rows &&
      col.every((symbol: unknown) => typeof symbol === 'string' &&
        Object.prototype.hasOwnProperty.call(game.symbols, symbol)));
}
