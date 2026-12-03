import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import type { GameStats } from '../../engine/types';
import { createBackup, parseBackup, restoreBackup, MAX_BACKUP_BYTES } from '../../utils/saveBackup';

export type GraphicsPreset = 'full' | 'balanced' | 'low';
interface Props {
  graphics: GraphicsPreset;
  onGraphics: (value: GraphicsPreset) => void;
  haptics: boolean;
  onHaptics: (value: boolean) => void;
  stats: GameStats;
  canManage: boolean;
  onClose: () => void;
}
export function CabinetPreferences({ graphics, onGraphics, haptics, onHaptics, stats, canManage, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState('');
  const [candidate, setCandidate] = useState<{ name: string; raw: string } | null>(null);
  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => { if (el?.open) el.close(); };
  }, []);
  function download() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(createBackup(), null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'SLOTY-save-' + new Date().toISOString().slice(0, 10) + '.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMessage('Backup download requested.');
  }
  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0];
    event.target.value = '';
    setCandidate(null);
    if (!selected) return;
    try {
      if (selected.size > MAX_BACKUP_BYTES) throw new Error('Backup is too large.');
      const raw = await selected.text();
      parseBackup(raw);
      setCandidate({ name: selected.name, raw });
      setMessage('Backup validated. Review before restoring.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to read backup.');
    }
  }
  function restore() {
    if (!candidate || !canManage) return;
    try {
      restoreBackup(candidate.raw);
      window.location.reload();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Restore failed.');
    }
  }
  return (
    <dialog ref={dialog} className="sloty-preferences" onCancel={event => { event.preventDefault(); onClose(); }} aria-labelledby="preferences-title">
      <header className="sloty-pref-header">
        <div><small>SLOTY / PLAYER TOOLS</small><h2 id="preferences-title">Cabinet preferences</h2></div>
        <button type="button" onClick={onClose} aria-label="Close cabinet preferences">×</button>
      </header>
      <section>
        <h3>Visual effects</h3>
        <div className="sloty-preset-grid">
          {(['full', 'balanced', 'low'] as const).map(mode => (
            <button key={mode} type="button" aria-pressed={graphics === mode} onClick={() => onGraphics(mode)}>
              <strong>{mode === 'full' ? 'Full' : mode === 'balanced' ? 'Balanced' : 'Low'}</strong>
              <small>{mode === 'full' ? 'Full ambience' : mode === 'balanced' ? 'No cursor particles' : 'Minimal ambient effects'}</small>
            </button>
          ))}
        </div>
        <p>System reduced-motion settings take priority.</p>
        <label className="sloty-pref-toggle"><span>Vibration feedback</span><input type="checkbox" checked={haptics} onChange={e => onHaptics(e.target.checked)} /></label>
      </section>
      <section>
        <h3>Lifetime statistics</h3>
        <div className="sloty-stat-grid">
          {[['Spins', stats.totalSpins], ['Virtual coins wagered', stats.totalWagered], ['Virtual coins won', stats.totalWon], ['Largest win', stats.biggestWin], ['Free spins', stats.freeSpinsPlayed], ['Hold & spin rounds', stats.holdAndSpinsPlayed]].map(([label, amount]) => (
            <div key={label}><small>{label}</small><strong>{amount.toLocaleString()}</strong></div>
          ))}
        </div>
      </section>
      <section>
        <h3>Portable save</h3>
        <p>Export local progress and settings as JSON. Restore on another browser. Active rounds and reel animations are not included.</p>
        <div className="sloty-pref-actions">
          <button type="button" onClick={download} disabled={!canManage}>Export save</button>
          <button type="button" onClick={() => file.current?.click()} disabled={!canManage}>Choose backup</button>
          <input ref={file} type="file" accept=".json,application/json" hidden onChange={choose} />
        </div>
        {!canManage && <p>Finish the current round, queued spins or bonus before managing saves.</p>}
        {candidate && <div className="sloty-restore-confirm"><p>Restore {candidate.name}? Matching save fields will be replaced. Export your current save first.</p><div className="sloty-pref-actions"><button type="button" onClick={restore} disabled={!canManage}>Restore &amp; reload</button><button type="button" onClick={() => setCandidate(null)}>Cancel</button></div></div>}
        {message && <p role="status">{message}</p>}
      </section>
      <footer>Virtual coins only. No real-money payouts.</footer>
    </dialog>
  );
}
