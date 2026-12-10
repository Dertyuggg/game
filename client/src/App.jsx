import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { socket, SERVER_URL } from './multiplayer/socket.js';
import { RoomClient, saveSession, loadSession, clearSession } from './multiplayer/RoomClient.js';
import { loadSettings, saveSettings } from './config/settings.js';
import MainMenu from './components/MainMenu.jsx';
import Lobby from './components/Lobby.jsx';
import Settings from './components/Settings.jsx';
import Credits from './components/Credits.jsx';
const Game = lazy(() => import('./components/Game.jsx')); // keeps the menu light: three.js loads on match start

export default function App() {
  const [screen, setScreen] = useState('menu'); // menu | settings | credits | lobby | match
  const [settings, setSettings] = useState(loadSettings);
  const [room, setRoom] = useState(null);
  const [me, setMe] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [connected, setConnected] = useState(false);
  const [connError, setConnError] = useState('');
  const noticeTimer = useRef();

  const flash = msg => { setNotice(msg); clearTimeout(noticeTimer.current); noticeTimer.current = setTimeout(() => setNotice(''), 4000); };
  const updateSettings = s => { setSettings(s); saveSettings(s); };
  const name = settings.name;

  // Socket lifecycle + automatic reconnect with the saved token
  useEffect(() => {
    const tryRejoin = async () => {
      const s = loadSession();
      if (!s) return;
      const res = await RoomClient.rejoin(s);
      if (res.ok) { setMe(res.playerId); setRoom(res.room); setScreen(res.room.status === 'in-match' ? 'match' : 'lobby'); }
      else { clearSession(); setRoom(null); setMe(null); setScreen('menu'); }
    };
    const onConnect = () => { setConnected(true); setConnError(''); tryRejoin(); };
    const onConnectError = err => setConnError(err?.message || 'unknown error');
    const onDisconnect = () => setConnected(false);
    const onState = r => { setRoom(r); if (r.status === 'lobby') setScreen(cur => (cur === 'match' ? 'lobby' : cur)); };
    const onJoined = () => flash('Your teammate has entered the facility.');
    const onLeft = () => flash('Your teammate left the room.');
    const onStart = () => setScreen('match');

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onConnectError);
    socket.on('room:state', onState);
    socket.on('room:player-joined', onJoined);
    socket.on('room:player-left', onLeft);
    socket.on('match:start', onStart);
    socket.connect();
    return () => {
      socket.off('connect', onConnect); socket.off('disconnect', onDisconnect); socket.off('connect_error', onConnectError);
      socket.off('room:state', onState); socket.off('room:player-joined', onJoined);
      socket.off('room:player-left', onLeft); socket.off('match:start', onStart);
      socket.disconnect();
    };
  }, []);

  const enterRoom = useCallback(res => {
    setBusy(false);
    if (!res.ok) { setError(res.error); return; }
    setError('');
    saveSession({ code: res.room.code, token: res.token });
    setMe(res.playerId); setRoom(res.room); setScreen('lobby');
  }, []);

  const create = async () => {
    if (!connected) return setError('Not connected to the server yet. Try again in a moment.');
    setBusy(true); setError(''); enterRoom(await RoomClient.create(name));
  };
  const join = async code => {
    if (!connected) return setError('Not connected to the server yet. Try again in a moment.');
    setBusy(true); setError(''); enterRoom(await RoomClient.join(code, name));
  };
  const leave = async () => {
    await RoomClient.leave(); clearSession();
    setRoom(null); setMe(null); setError(''); setScreen('menu');
  };
  const ready = async value => { const r = await RoomClient.ready(value); if (!r.ok) setError(r.error); };
  const start = async () => { const r = await RoomClient.start(); if (!r.ok) setError(r.error); else setError(''); };

  return (
    <main className="shell">
      <div className="bg" aria-hidden="true" />
      <div className={connected ? 'conn on' : 'conn'} title={connected ? 'Connected' : 'Connecting to server'}>
        {connected ? 'Online' : 'Connecting…'}
      </div>
      {!connected && (
        <div className="diag" role="status">
          <div>Server: {SERVER_URL}</div>
          {connError && <div>Error: {connError}</div>}
          {SERVER_URL.includes('localhost') && location.hostname !== 'localhost' && (
            <div>VITE_SERVER_URL is not set in this build. Set it in Vercel and redeploy.</div>
          )}
        </div>
      )}

      {screen === 'menu' && (
        <MainMenu name={name} setName={n => updateSettings({ ...settings, name: n })} busy={busy} error={error}
          onCreate={create} onJoin={join} onSettings={() => setScreen('settings')} onCredits={() => setScreen('credits')} />
      )}
      {screen === 'settings' && <Settings settings={settings} onChange={updateSettings} onBack={() => setScreen('menu')} />}
      {screen === 'credits' && <Credits onBack={() => setScreen('menu')} />}
      {screen === 'lobby' && room && (
        <Lobby room={room} me={me} notice={notice} error={error} onReady={ready} onStart={start} onLeave={leave} />
      )}
      <Suspense fallback={<section className="panel narrow"><h2>Preparing our little world…</h2></section>}>
      {screen === 'match' && room && (
        <Game settings={settings} onSettingsChange={updateSettings} roomCode={room.code} onLeave={leave}
          ctx={{
            myId: me,
            mateId: room.players.find(p => p.id !== me)?.id,
            mateName: room.players.find(p => p.id !== me)?.name || 'Teammate',
            spawnIndex: Math.max(0, room.players.findIndex(p => p.id === me)),
          }} />
      )}
      </Suspense>
    </main>
  );
}
