"use client";
export default function PanelError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="pn-empty" role="alert">
      <h1>No se pudo abrir esta parte del panel</h1>
      <p>La base de datos no respondió o le falta una actualización. Tus datos no cambiaron.</p>
      <button className="pn-btn" onClick={reset}>Intentar otra vez</button>
    </div>
  );
}
