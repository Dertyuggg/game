export default function Credits({ onBack }) {
  return (
    <section className="panel narrow credits">
      <h2>Credits</h2>
      <p>Made for me love</p>
      <p>byee betsy :3</p>
      <div className="actions"><button className="btn" onClick={onBack}>Back</button></div>
    </section>
  );
}
