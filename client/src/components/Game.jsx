import { useEffect, useRef, useState } from 'react';
import { GameEngine } from '../game/GameEngine.js';
import { GameNet } from '../multiplayer/GameNet.js';
import { socket } from '../multiplayer/socket.js';
import Settings from './Settings.jsx';

const CONTROLS = [
  ['Move', 'W A S D'], ['Look', 'Mouse'], ['Jump', 'Space'], ['Sprint', 'Shift'],
  ['Crouch', 'Ctrl or C'], ['Shoot', 'Left click'], ['Aim', 'Right click'], ['Reload', 'R'],
  ['Buy gun / ammo', 'E at a wall'], ['Switch gun', '1 / 2 / Q'], ['Pause', 'Esc'],
];
const mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export default function Game({ settings, onSettingsChange, ctx, roomCode, onLeave }) {
  const mountRef = useRef(null);
  const engineRef = useRef(null);
  const settingsRef = useRef(settings);
  const idRef = useRef(1);
  const [locked, setLocked] = useState(false);
  const [hud, setHud] = useState(null);
  const [hit, setHit] = useState(null);
  const [error, setError] = useState('');
  const [lockNote, setLockNote] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [announce, setAnnounce] = useState(null);
  const [notice, setNotice] = useState(null);
  const [dmgKey, setDmgKey] = useState(0);
  const [popups, setPopups] = useState([]);
  const [results, setResults] = useState(null);

  useEffect(() => {
    let engine;
    try {
      engine = new GameEngine(mountRef.current, settingsRef.current, {
        onHud: setHud,
        onHit: info => setHit({ id: idRef.current++, ...info }),
        onLockChange: l => { setLocked(l); if (l) setLockNote(''); },
        onLockError: () => setLockNote('The browser blocked mouse capture. Wait a second, then click again.'),
        onAnnounce: d => setAnnounce({ id: idRef.current++, ...d }),
        onNotice: text => setNotice({ id: idRef.current++, text }),
        onDamage: () => setDmgKey(k => k + 1),
        onPoints: amt => {
          const id = idRef.current++;
          setPopups(p => [...p.slice(-3), { id, amt }]);
          setTimeout(() => setPopups(p => p.filter(x => x.id !== id)), 900);
        },
        onMatchEnd: setResults,
      }, { ...ctx, socket });
      if (new URLSearchParams(window.location.search).has('debug')) window.__engine = engine;
    } catch (e) {
      setError(e.message === 'WEBGL_UNAVAILABLE'
        ? "This browser can't run 3D graphics (WebGL). Try the latest Chrome or Safari, and make sure hardware acceleration is on."
        : 'The game failed to start.');
      return undefined;
    }
    engineRef.current = engine;
    engine.start();
    return () => { engine.dispose(); engineRef.current = null; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.myId, ctx.spawnIndex]);

  useEffect(() => { settingsRef.current = settings; engineRef.current?.applySettings(settings); }, [settings]);
  useEffect(() => { if (!announce) return undefined; const t = setTimeout(() => setAnnounce(null), 3200); return () => clearTimeout(t); }, [announce]);
  useEffect(() => { if (!notice) return undefined; const t = setTimeout(() => setNotice(null), 3500); return () => clearTimeout(t); }, [notice]);

  if (error) {
    return (
      <div className="game"><div className="overlay"><section className="panel narrow">
        <h2>Can't start the game</h2><p>{error}</p>
        <div className="actions"><button className="btn" onClick={onLeave}>Leave</button></div>
      </section></div></div>
    );
  }

  const h = hud;
  const teamStatus = !h ? 'ALIVE' : h.down && (!h.mate || h.mate.st === 'down') ? 'DOWN' : h.down || h.mate?.st === 'down' ? 'ONE DOWN' : 'ALIVE';
  const lowHp = h && !h.down && h.hp <= 35;

  return (
    <div className="game">
      <div className="viewport" ref={mountRef} />

      {!results && h && (
        <>
          {dmgKey > 0 && <div key={dmgKey} className="dmg-flash" aria-hidden="true" />}
          {lowHp && <div className="low-hp" aria-hidden="true" />}
          {h.scoped && <div className="scope" aria-hidden="true" />}
          {h.down && <div className="down-screen"><strong>You're down</strong><span>Hold on. You come back at the start of the next round.</span></div>}

          <div className="round-box" aria-live="polite">
            <div className="round-num">ROUND {String(h.round || 0).padStart(2, '0')}</div>
            {h.phase === 'countdown' && <div className="round-sub">GET READY: {Math.ceil(h.phaseT)}</div>}
            {h.phase === 'intermission' && <div className="round-sub">NEXT ROUND IN {Math.ceil(h.phaseT)}</div>}
            {h.phase === 'active' && <div className="round-sub">ZOMBIES REMAINING: {h.remaining}</div>}
            <div className={`round-team${teamStatus === 'ALIVE' ? '' : ' warn'}`}>TEAM STATUS: {teamStatus}</div>
          </div>

          {announce && (
            <div key={announce.id} className="announce"><strong>ROUND {announce.round}</strong><span>{announce.line}</span></div>
          )}
          {notice && <div key={notice.id} className="notice-toast">{notice.text}</div>}

          {h.mate && (
            <div className="hud hud-tr">
              <span className="label">{h.mate.name}{!h.mate.c ? ' (reconnecting)' : ''}</span>
              <div className="bar mate"><i style={{ width: `${(h.mate.hp / h.mate.maxHp) * 100}%` }} /></div>
              {h.mate.st === 'down' && <span className="down-tag">DOWN</span>}
            </div>
          )}

          {locked && (
            <>
              <div className="crosshair" aria-hidden="true" />
              {hit && <div key={hit.id} className={`hitmarker${hit.head ? ' head' : ''}${hit.killed ? ' kill' : ''}`} aria-hidden="true" />}
              {h.prompt && <div className={`prompt${h.prompt.affordable ? '' : ' poor'}`}>{h.prompt.text}</div>}
            </>
          )}
          <div className="popups" aria-hidden="true">{popups.map(p => <span key={p.id}>+{p.amt}</span>)}</div>

          <div className="hud hud-bl">
            <div className="points">{h.pts}</div>
            <span className="label">Health</span>
            <div className="bar"><i style={{ width: `${(h.hp / h.maxHp) * 100}%` }} /></div>
          </div>
          <div className="hud hud-br">
            <ul className="slots-hud">
              {h.slots.map((n, i) => <li key={i} className={i === h.cur ? 'on' : ''}>{i + 1} {n || '-'}</li>)}
            </ul>
            <span className="label">{h.weapon.name}</span>
            <strong className="ammo">
              {h.weapon.reloading ? 'Reloading' : `${h.weapon.mag} / ${h.weapon.reserve < 0 ? '∞' : h.weapon.reserve}`}
            </strong>
          </div>
        </>
      )}
      {settings.showFps && h && <div className="hud hud-tl">{h.fps} FPS</div>}
      {!h && !results && <div className="hud hud-tl">Connecting to match…</div>}

      {results && (
        <div className="overlay">
          <section className="panel results">
            <h2>Well... at least we survived together.</h2>
            <div className="stat-row"><span>Highest round</span><strong>{results.round}</strong></div>
            <div className="stat-row"><span>Time survived</span><strong>{mmss(results.time)}</strong></div>
            <div className="stat-row"><span>Zombies eliminated</span><strong>{results.kills}</strong></div>
            <table className="stats"><thead><tr><th>Player</th><th>Kills</th><th>Headshots</th><th>Accuracy</th><th>Points</th></tr></thead>
              <tbody>{results.players.map(p => (
                <tr key={p.id}><td>{p.name}{p.id === ctx.myId ? ' (you)' : ''}</td><td>{p.kills}</td><td>{p.headshots}</td><td>{p.accuracy}%</td><td>{p.points}</td></tr>
              ))}</tbody></table>
            <p className="status">Good game. Same team next time?</p>
            <div className="actions">
              <button className="btn primary" onClick={() => GameNet.rematch()}>Play again</button>
              <button className="btn" onClick={onLeave}>Leave</button>
            </div>
          </section>
        </div>
      )}

      {!locked && !results && (
        <div className="overlay">
          {showSettings ? (
            <Settings settings={settings} onChange={onSettingsChange} onBack={() => setShowSettings(false)} />
          ) : (
            <section className="panel">
              <h2>Emergency Entrance</h2>
              <p>Survive the waves together{roomCode ? ` (room ${roomCode})` : ''}. Zombies climb in through the windows. Glowing gun outlines on the walls are guns you can buy; use one again to refill its ammo.</p>
              <ul className="controls">
                {CONTROLS.map(([a, k]) => <li key={a}><span>{a}</span><kbd>{k}</kbd></li>)}
              </ul>
              {lockNote && <p className="error">{lockNote}</p>}
              <div className="actions">
                <button className="btn primary" onClick={() => engineRef.current?.lock()}>Click to play</button>
                <button className="btn" onClick={() => setShowSettings(true)}>Settings</button>
                <button className="btn" onClick={onLeave}>Leave match</button>
              </div>
              <p className="hint">The match keeps running while you pause. On Mac, use C to crouch.</p>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
