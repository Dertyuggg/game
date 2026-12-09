import { useEffect, useRef, useState } from 'react';
import { GameEngine } from '../game/GameEngine.js';
import { WEAPONS } from '../config/weapons.js';
import Settings from './Settings.jsx';

const CONTROLS = [
  ['Move', 'W A S D'], ['Look', 'Mouse'], ['Jump', 'Space'], ['Sprint', 'Shift'],
  ['Crouch', 'Ctrl or C'], ['Shoot', 'Left click'], ['Aim', 'Right click'], ['Reload', 'R'], ['Pause', 'Esc'],
];

export default function Game({ settings, onSettingsChange, spawnIndex = 0, roomCode, onLeave }) {
  const mountRef = useRef(null);
  const engineRef = useRef(null);
  const settingsRef = useRef(settings);
  const [locked, setLocked] = useState(false);
  const [hud, setHud] = useState({ mag: WEAPONS.pistol.magSize, reserve: Infinity, reloading: false, health: 100, fps: 0 });
  const [hit, setHit] = useState(null);
  const [error, setError] = useState('');
  const [lockNote, setLockNote] = useState('');
  const [showSettings, setShowSettings] = useState(false);

  useEffect(() => {
    let engine;
    try {
      engine = new GameEngine(mountRef.current, settingsRef.current, {
        onHud: setHud,
        onHit: info => setHit({ id: performance.now(), ...info }),
        onLockChange: l => { setLocked(l); if (l) setLockNote(''); },
        onLockError: () => setLockNote('The browser blocked mouse capture. Wait a second, then click Resume again.'),
      }, spawnIndex);
    } catch (e) {
      setError(e.message === 'WEBGL_UNAVAILABLE'
        ? "This browser can't run 3D graphics (WebGL). Try the latest Chrome or Safari, and make sure hardware acceleration is on."
        : 'The game failed to start.');
      return undefined;
    }
    engineRef.current = engine;
    if (new URLSearchParams(window.location.search).has('sandbox')) window.__engine = engine; // debug handle, sandbox only
    engine.start();
    return () => { engine.dispose(); engineRef.current = null; };
  }, [spawnIndex]);

  useEffect(() => { settingsRef.current = settings; engineRef.current?.applySettings(settings); }, [settings]);

  if (error) {
    return (
      <div className="game"><div className="overlay"><section className="panel narrow">
        <h2>Can't start the game</h2><p>{error}</p>
        <div className="actions"><button className="btn" onClick={onLeave}>Leave</button></div>
      </section></div></div>
    );
  }

  return (
    <div className="game">
      <div className="viewport" ref={mountRef} />

      {locked && (
        <>
          <div className="crosshair" aria-hidden="true" />
          {hit && <div key={hit.id} className={`hitmarker${hit.head ? ' head' : ''}${hit.killed ? ' kill' : ''}`} aria-hidden="true" />}
          <div className="hud hud-bl">
            <span className="label">Health</span>
            <div className="bar"><i style={{ width: `${hud.health}%` }} /></div>
          </div>
          <div className="hud hud-br">
            <span className="label">{WEAPONS.pistol.name}</span>
            <strong className="ammo">{hud.reloading ? 'Reloading' : `${hud.mag} / ${hud.reserve === Infinity ? '∞' : hud.reserve}`}</strong>
          </div>
        </>
      )}
      {settings.showFps && <div className="hud hud-tl">{hud.fps} FPS</div>}

      {!locked && (
        <div className="overlay">
          {showSettings ? (
            <Settings settings={settings} onChange={onSettingsChange} onBack={() => setShowSettings(false)} />
          ) : (
            <section className="panel">
              <h2>Emergency Entrance</h2>
              <p>Training range: shoot the dummies. Zombies arrive in the next phase{roomCode ? ` (room ${roomCode})` : ''}.</p>
              <ul className="controls">
                {CONTROLS.map(([a, k]) => <li key={a}><span>{a}</span><kbd>{k}</kbd></li>)}
              </ul>
              {lockNote && <p className="error">{lockNote}</p>}
              <div className="actions">
                <button className="btn primary" onClick={() => engineRef.current?.lock()}>Click to play</button>
                <button className="btn" onClick={() => setShowSettings(true)}>Settings</button>
                <button className="btn" onClick={onLeave}>Leave match</button>
              </div>
              <p className="hint">Pausing only affects you. On Mac, use C to crouch.</p>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
