export default function Bald({ titel, text }) {
  return (
    <section className="seite">
      <h1 className="seiten-titel">{titel}</h1>
      <div className="leer">
        <p className="leer-gross">Kommt bald</p>
        <p>{text}</p>
      </div>
    </section>
  );
}
