import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Empty, Loading, PageHead, Panel } from "@/components/admin/ui";
import { getAdmin } from "@/lib/admin";
import { AUDIT_LABEL, auditValue, fieldLabel } from "@/lib/admin/audit";
import { dateTime } from "@/lib/admin/dates";

export const metadata: Metadata = { title: "Cambios" };
const VERB = { crea: "Agregó", cambia: "Cambió", borra: "Borró" } as const;
async function Log({ searchParams }: { searchParams: PageProps<"/admin/cambios">["searchParams"] }) {
  const { tipo } = await searchParams, admin = await getAdmin(), all = await admin.audit(300), kinds = Object.keys(AUDIT_LABEL).filter((k) => all.some((e) => e.table === k)), only = typeof tipo === "string" && kinds.includes(tipo) ? tipo : null, rows = all.filter((e) => !only || e.table === only);
  if (!all.length) return <Empty title="Sin cambios registrados">Desde ahora queda anotado quién cambia precios, marcos, portada, costos y permisos.</Empty>;
  return (
    <>
      <nav className="pn-seg pn-tabs" aria-label="Filtrar"><Link href="/admin/cambios" aria-current={!only ? "page" : undefined}>Todo</Link>{kinds.map((k) => <Link key={k} href={`/admin/cambios?tipo=${k}`} aria-current={k === only ? "page" : undefined}>{AUDIT_LABEL[k]}</Link>)}</nav>
      <Panel id="registro" title={only ? AUDIT_LABEL[only] : "Últimos cambios"}>
        <ol className="pn-log">{rows.map((e) => <li key={e.id}><strong>{VERB[e.action]}: {AUDIT_LABEL[e.table] ?? e.table}</strong>{e.subject && e.subject !== AUDIT_LABEL[e.table] && `, ${e.subject}`}
          {e.changes.length > 0 && <ul className="pn-changes">{e.changes.map((c) => <li key={c.field}>{fieldLabel(c.field)}: <s>{auditValue(c.field, c.from)}</s> <b>{auditValue(c.field, c.to)}</b></li>)}</ul>}
          <small>{dateTime(e.at)}, {e.who ?? "cuenta retirada"}</small></li>)}</ol>
        {all.length === 300 && <p className="pn-soft pn-small">Se muestran los 300 más recientes.</p>}
      </Panel>
    </>
  );
}
export default function CambiosPage({ searchParams }: PageProps<"/admin/cambios">) {
  return <><PageHead title="Cambios" note="Quién cambió qué y cuándo. Nadie puede editar ni borrar este registro. No guarda recetas ni datos de clientes; los movimientos de cada pedido están en su propio historial." /><Suspense fallback={<Loading />}><Log searchParams={searchParams} /></Suspense></>;
}
