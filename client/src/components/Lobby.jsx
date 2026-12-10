import { useState } from 'react';

export default function Lobby({ room, me, notice, error, onReady, onStart, onLeave }) {
  const [copied, setCopied] = useState(false);
  const myself = room.players.find(p => p.id === me);
  const isHost = room.hostId === me;
  const full = room.players.length === 2;
  const allReady = room.players.length >= 1 && room.players.every(p => p.ready);

  const copy = async () => {
    try { await navigator.clipboard.writeText(room.code); setCopied(true); setTimeout(() => setCopied(false), 1500); }
    catch { /* clipboard blocked: code is visible to copy manually */ }
  };

  const slots = [0, 1].map(i => room.players[i] || null);

  return (
    <section className="panel">
      <div className="code-row">
        <div>
          <span className="label">Room code</span>
          <strong className="code">{room.code}</strong>
        </div>
        <button className="btn small" onClick={copy}>{copied ? 'Copied' : 'Copy code'}</button>
      </div>

      <ul className="slots">
        {slots.map((p, i) => (
          <li key={i} className={p ? (p.ready ? 'slot ready' : 'slot') : 'slot empty'}>
            <span className="who">
              {p ? p.name : 'Open (optional for solo)'}{p?.id === me ? ' (you)' : ''}
              {p?.isHost && <em className="badge">Host</em>}
            </span>
            <span className="state">
              {!p ? 'Solo / Co-op' : !p.connected ? 'Reconnecting…' : p.ready ? 'Ready' : 'Not ready'}
            </span>
          </li>
        ))}
      </ul>

      <p className="status" aria-live="polite">
        {!full
          ? (myself?.ready
            ? 'Ready for solo play — start anytime, or share code for duo.'
            : 'Ready up to play solo, or wait for your teammate.')
          : allReady
            ? "Looks like we're ready. Stay alive."
            : 'Both players are here. Ready up.'}
      </p>
      {notice && <p className="notice" aria-live="polite">{notice}</p>}
      {error && <p className="error" role="alert">{error}</p>}

      <div className="actions">
        <button className={myself?.ready ? 'btn' : 'btn primary'} disabled={!myself?.connected} onClick={() => onReady(!myself?.ready)}>
          {myself?.ready ? 'Not ready' : 'Ready'}
        </button>
        {isHost && (
          <button className="btn primary" disabled={!room.canStart} onClick={onStart}>Start match</button>
        )}
        <button className="btn" onClick={onLeave}>Leave</button>
      </div>
      {!isHost && full && <p className="hint">The host starts the match once you're both ready.</p>}
    </section>
  );
}
