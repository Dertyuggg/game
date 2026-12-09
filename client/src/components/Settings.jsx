export default function Settings({ settings, onChange, onBack }) {
  const set = (k, v) => onChange({ ...settings, [k]: v });
  const slider = (k, label, min, max, step) => (
    <label className="row">
      <span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={settings[k]}
        onChange={e => set(k, Number(e.target.value))} />
      <output>{Number(settings[k]).toFixed(2)}</output>
    </label>
  );
  return (
    <section className="panel narrow">
      <h2>Settings</h2>
      <label className="row">
        <span>Graphics quality</span>
        <select value={settings.graphics} onChange={e => set('graphics', e.target.value)}>
          <option value="low">Low (recommended for older Macs)</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
        </select>
      </label>
      {slider('sensitivity', 'Mouse sensitivity', 0.2, 3, 0.05)}
      {slider('master', 'Master volume', 0, 1, 0.05)}
      {slider('music', 'Music volume', 0, 1, 0.05)}
      {slider('effects', 'Effects volume', 0, 1, 0.05)}
      <label className="row">
        <span>Show performance display</span>
        <input type="checkbox" checked={settings.showFps} onChange={e => set('showFps', e.target.checked)} />
      </label>
      <div className="actions"><button className="btn" onClick={onBack}>Back</button></div>
    </section>
  );
}
