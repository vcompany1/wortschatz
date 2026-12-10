// Eigener Dialog statt alert/confirm (CLAUDE.md).
export default function Modal({ titel, children, aktionen }) {
  return (
    <div className="modal-hintergrund" role="presentation">
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-titel">
        <h2 id="modal-titel">{titel}</h2>
        <div className="modal-text">{children}</div>
        <div className="modal-aktionen">{aktionen}</div>
      </div>
    </div>
  );
}
