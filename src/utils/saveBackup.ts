import { storage } from './storage';
import { getAllGames } from '../games/gameRegistry';
import { normalizeGameStats } from './playerState';
import { normalizeQuotaState, quotaManager } from '../engine/quotaSystem';

const games = getAllGames();
const numericKeys = ['sloty_balance', 'sloty_xp', 'sloty_peak_balance', 'sloty_bonus_time', 'sloty_lines', 'sloty_bet_per_line', 'sloty_fever_charge', 'sloty_sfx_volume', 'sloty_music_volume'];
const booleanKeys = ['sloty_muted', 'sloty_turbo', 'sloty_floor_mode', 'sloty_mobile_companion', 'sloty_music_enabled', 'sloty_haptics'];
const quotaKeys = games.map(game => 'sloty_quota_' + game.id);
const keys = [...numericKeys, ...booleanKeys, ...quotaKeys, 'sloty_stats', 'sloty_active_game', 'sloty_scene', 'sloty_graphics'];
export const MAX_BACKUP_BYTES = 128 * 1024;

export function createBackup() {
  const data: Record<string, string> = {};
  for (const key of keys) {
    const value = storage.getItem(key);
    if (value !== null) data[key] = value;
  }
  return { format: 'SLOTY', version: 1, exportedAt: new Date().toISOString(), data };
}

export function parseBackup(raw: string): Record<string, string> {
  if (raw.length > MAX_BACKUP_BYTES) throw new Error('Backup is too large.');
  const backup = JSON.parse(raw);
  if (!backup || backup.format !== 'SLOTY' || backup.version !== 1 ||
      !backup.data || typeof backup.data !== 'object' || Array.isArray(backup.data)) {
    throw new Error('Unsupported SLOTY backup format.');
  }
  const data: Record<string, string> = {};
  for (const key of keys) {
    if (!Object.prototype.hasOwnProperty.call(backup.data, key)) continue;
    const value: unknown = backup.data[key];
    if (typeof value !== 'string' || value.length > 32000) throw new Error('Invalid value: ' + key);
    if (numericKeys.includes(key)) {
      const n = Number(value);
      if (!value.trim() || !Number.isSafeInteger(n) || n < 0) throw new Error('Invalid number: ' + key);
      if (['sloty_fever_charge', 'sloty_sfx_volume', 'sloty_music_volume'].includes(key) && n > 100) throw new Error('Out of range: ' + key);
    }
    if (booleanKeys.includes(key) && value !== 'true' && value !== 'false') throw new Error('Invalid setting: ' + key);
    data[key] = value;
  }
  if (!Object.keys(data).length) throw new Error('No recognized save data.');
  if (data.sloty_active_game !== undefined && !games.some(game => game.id === data.sloty_active_game)) throw new Error('Unknown cabinet.');
  if (data.sloty_scene !== undefined && !['VAULT', 'PENTHOUSE', 'MINT', 'HEIST'].includes(data.sloty_scene)) throw new Error('Unknown scene.');
  if (data.sloty_graphics !== undefined && !['full', 'balanced', 'low'].includes(data.sloty_graphics)) throw new Error('Unknown graphics preset.');
  function readObject(value: string): unknown {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Invalid saved object.');
    return parsed;
  }
  if (data.sloty_stats !== undefined) data.sloty_stats = JSON.stringify(normalizeGameStats(readObject(data.sloty_stats)));
  for (const game of games) {
    const key = 'sloty_quota_' + game.id;
    if (data[key] !== undefined) data[key] = JSON.stringify(normalizeQuotaState(readObject(data[key]), quotaManager.getTiers(game.id)));
  }
  return data;
}

export function restoreBackup(raw: string): void {
  const data = parseBackup(raw);
  const previous = new Map<string, string | null>();
  try {
    for (const [key, value] of Object.entries(data)) {
      previous.set(key, storage.getItem(key));
      storage.setItem(key, value);
      if (storage.getItem(key) !== value) throw new Error('Storage rejected ' + key);
    }
  } catch (error) {
    let rollbackFailed = false;
    for (const [key, old] of [...previous].reverse()) {
      if (old === null) storage.removeItem(key);
      else storage.setItem(key, old);
      if (storage.getItem(key) !== old) rollbackFailed = true;
    }
    if (rollbackFailed) throw new Error('Restore failed and storage could not fully roll back. Keep your original backup.');
    throw error;
  }
}
