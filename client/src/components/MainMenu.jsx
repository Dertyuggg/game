import { useState } from 'react';

export default function MainMenu({ name, setName, busy, error, onCreate, onJoin, onSettings, onCredits }) {
  const [mode, setMode] = useState('root'); // root | join
  const [code, setCode] = useState('');
  const submitJoin = e => { e.preventDefault(); onJoin(code); };

  return (
    <section className="menu">
      <header>
        <h1>Our Little Arena</h1>
        <p className="sub">Solo or 2-player co-op. One world. Endless waves.</p>
        <p className="tag">Some worlds are worth surviving together.</p>
      </header>

      <label className="field">
        <span>Your name</span>
        <input value={name} maxLength={16} placeholder="Player" onChange={e => setName(e.target.value)} />
      </label>

      {mode === 'root' && (
        <nav className="stack">
          <button className="btn primary" disabled={busy} onClick={onCreate}>Play together</button>
          <button className="btn" disabled={busy} onClick={onCreate}>Create private room</button>
          <button className="btn" disabled={busy} onClick={() => setMode('join')}>Join room</button>
          <button className="btn" onClick={onSettings}>Settings</button>
          <button className="btn" onClick={onCredits}>Credits</button>
        </nav>
      )}

      {mode === 'join' && (
        <form className="stack" onSubmit={submitJoin}>
          <label className="field">
            <span>Room code</span>
            <input className="code-input" autoFocus value={code} maxLength={5} placeholder="ABCDE"
              onChange={e => setCode(e.target.value.toUpperCase())} />
          </label>
          <button className="btn primary" disabled={busy || code.length !== 5}>Join room</button>
          <button type="button" className="btn" onClick={() => setMode('root')}>Back</button>
        </form>
      )}

      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}
