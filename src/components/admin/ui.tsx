import Image from "next/image";
import type { ReactNode } from "react";
import { LEVEL_LABEL, type StockLevel } from "@/lib/admin/stock";
import { STATUS_LABEL, type OrderStatus } from "@/lib/admin/order-status";
import type { Variant } from "@/lib/admin/types";

export function PageHead({ title, note, children }: { title: string; note?: ReactNode; children?: ReactNode }) {
  return <header className="pn-head"><div><h1>{title}</h1>{note && <p>{note}</p>}</div>{children && <div className="pn-head-end">{children}</div>}</header>;
}
export function Panel({ title, note, end, children, id }: { title: string; note?: ReactNode; end?: ReactNode; children: ReactNode; id: string }) {
  return <section className="pn-panel" aria-labelledby={id}><div className="pn-panel-head"><div><h2 id={id}>{title}</h2>{note && <p>{note}</p>}</div>{end}</div>{children}</section>;
}
export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return <div className="pn-empty"><h2>{title}</h2>{children && <p>{children}</p>}{action}</div>;
}
export const Loading = () => <p role="status" className="pn-loading">Cargando…</p>;
const TONE: Record<OrderStatus, string> = { pending_payment: "idle", rejected: "bad", paid: "act", ordered: "act", shipped: "go", delivered: "good", cancelled: "idle" };
export const Status = ({ s }: { s: OrderStatus }) => <span className={`pn-status pn-${TONE[s]}`}>{STATUS_LABEL[s]}</span>;
const LEVEL: Record<StockLevel, string> = { quiebre: "bad", bajo: "act", ok: "good", sin_control: "idle" };
export const Level = ({ l }: { l: StockLevel }) => <span className={`pn-status pn-${LEVEL[l]}`}>{LEVEL_LABEL[l]}</span>;
export const Thumb = ({ src, big }: { src: string | null; big?: boolean }) => <span className="pn-thumb">{src && <Image src={src} alt="" width={big ? 360 : 72} height={big ? 240 : 48} sizes={big ? "(max-width: 600px) 90vw, 260px" : "72px"} />}</span>;
export const Swatch = ({ v }: { v: Variant }) => <i aria-hidden="true" className="pn-swatch" style={{ background: v.hex2 ? `linear-gradient(135deg, ${v.hex} 50%, ${v.hex2} 50%)` : v.hex }} />;
export const code = (id: string) => (id.startsWith("dddd0000") ? `E${id.slice(-4)}` : id.slice(0, 8).toUpperCase());
export const DemoClosed = ({ children }: { children: ReactNode }) => <div className="pn-empty"><h2>No disponible en la versión de prueba</h2><p>{children}</p></div>;
