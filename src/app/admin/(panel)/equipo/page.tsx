import type { Metadata } from "next";
import { Suspense } from "react";
import { setRole } from "@/app/admin/panel-actions";
import { ActionForm } from "@/components/admin/action-form";
import { Loading, PageHead, Panel } from "@/components/admin/ui";
import { getAdmin } from "@/lib/admin";
import { dateTime } from "@/lib/admin/dates";
import { ROLE_LABEL, ROLE_NOTE, type Role } from "@/lib/admin/roles";

export const metadata: Metadata = { title: "Equipo" };
const CAN: [string, boolean][] = [["Ver pedidos y datos de despacho", true], ["Pedir el marco, despachar y confirmar entregas", true], ["Registrar entradas, salidas y conteos de stock", true], ["Cobrar a mano, cancelar o devolver dinero", false], ["Ver costos, márgenes y análisis", false], ["Ver recetas y cotizaciones", false], ["Cambiar precios, marcos, portada y modelos 3D", false], ["Dar o quitar permisos", false]];
async function Team() {
  const admin = await getAdmin(), list = await admin.members(), roles: Role[] = ["ventas", "admin", "customer"];
  return (
    <div className="pn-two">
      <Panel id="personas" title="Quién entra al panel">
        <div className="pn-stack"><table><thead><tr><th>Persona</th><th>Permiso</th><th>Cuenta creada</th></tr></thead><tbody>{list.map((m) => <tr key={m.id}><td className="pn-wide"><strong>{m.name ?? m.email}</strong><small>{m.name ? m.email : ""}{m.you && (m.name ? ", eres tú" : "Eres tú")}</small></td><td>{ROLE_LABEL[m.role]}</td><td className="pn-hide">{dateTime(m.since)}</td></tr>)}</tbody></table></div>
        <h3 className="pn-h3">Qué puede hacer cada uno</h3>
        <table className="pn-can"><thead><tr><th>Permiso</th><th>Ventas</th><th>Administrador</th></tr></thead><tbody>{CAN.map(([t, v]) => <tr key={t}><td>{t}</td><td className={v ? "pn-good" : "pn-soft"}>{v ? "Sí" : "No"}</td><td className="pn-good">Sí</td></tr>)}</tbody></table>
      </Panel>
      <Panel id="permiso" title="Cambiar un permiso" note="La persona tiene que haberse registrado antes en la tienda y confirmado su correo.">
        <ActionForm action={setRole} label="Guardar permiso" reset>
          <label className="pn-field"><span>Correo de la cuenta</span><input name="email" type="email" required maxLength={160} autoComplete="off" autoCapitalize="none" /></label>
          <fieldset className="pn-pick"><legend className="pn-legend">Permiso</legend>{roles.map((r, i) => <label key={r}><input type="radio" name="role" value={r} defaultChecked={!i} /><span><strong>{r === "customer" ? "Quitar del panel" : ROLE_LABEL[r]}</strong><small>{r === "customer" ? "Queda como cliente: compra, pero no entra aquí." : ROLE_NOTE[r]}</small></span></label>)}</fieldset>
          <label className="pn-check"><input type="checkbox" name="confirm" />Si es administrador: entiendo que podrá ver recetas, cambiar precios y dar permisos</label>
        </ActionForm>
        <p className="pn-soft pn-small">No puedes cambiar tu propio permiso y siempre queda al menos un administrador. Cada cambio se anota en Cambios.</p>
      </Panel>
    </div>
  );
}
export default function EquipoPage() {
  return <><PageHead title="Equipo" /><Suspense fallback={<Loading />}><Team /></Suspense></>;
}
