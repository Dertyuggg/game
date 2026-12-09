export default function Credits({ onBack }) {
  return (
    <section className="panel narrow credits">
      <h2>Credits</h2>
      <p>Made with love, patience, and way too many lines of code.</p>
      <p>Dedicated to my favorite teammate.</p>
      <div className="actions"><button className="btn" onClick={onBack}>Back</button></div>
    </section>
  );
}
