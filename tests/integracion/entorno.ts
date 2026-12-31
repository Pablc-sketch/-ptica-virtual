import { execFile } from "node:child_process";
import { createHmac } from "node:crypto";

// Reemplazos para la prueba completa: las dos bases son Postgres locales de verdad y Mercado Pago es una imitación en memoria.
const PSQL = `${process.env.PG_BIN ?? "/usr/lib/postgresql/16/bin"}/psql`;
export const STORE_DB = process.env.STORE_DB ?? "tienda_it", LENTIA_DB = process.env.LENTIA_DB ?? "lentia_it";
function psql(db: string, sql: string): Promise<string> {
  return new Promise((ok, fail) => {
    const p = execFile(PSQL, ["-d", db, "-X", "-q", "-t", "-A", "-v", "ON_ERROR_STOP=1", "-v", "VERBOSITY=verbose"], { maxBuffer: 1e7 }, (e, out, err) => (e ? fail(new Error(err || e.message)) : ok(out.trim())));
    p.stdin!.end(sql);
  });
}
export const sql = async <T = unknown>(db: string, query: string, as = ""): Promise<T> => JSON.parse((await psql(db, `select set_config('request.jwt.claim.sub', '${as}', false) \\g /dev/null
select coalesce(jsonb_agg(to_jsonb(x)), '[]') from (${query}) x;`)) || "[]");
export const run = (db: string, statements: string) => psql(db, statements);

const TABLES = new Set(["claim_lentia_jobs", "store_availability", "store_lentia_ids", "tienda_stock", "tienda_marcos"]);
const lit = (v: unknown): string => v === null || v === undefined ? "null" : `'${(Array.isArray(v) && v.every((x) => typeof x === "string") ? `{${v.join(",")}}` : typeof v === "object" ? JSON.stringify(v) : String(v)).replaceAll("'", "''")}'`;
/** Llama igual que supabase-js: con el rol público, o como una persona con sesión. */
export function client(db: string, state: { user: string | null; down: boolean }) {
  return {
    async rpc(name: string, args: Record<string, unknown> = {}) {
      if (state.down) throw new TypeError("fetch failed");
      const call = `public.${name}(${Object.entries(args).map(([k, v]) => `${k} => ${lit(v)}`).join(", ")})`, uid = state.user ?? "";
      const claims = JSON.stringify(state.user ? { role: "authenticated", sub: uid } : { role: "anon" });
      try {
        const out = await psql(db, `select set_config('request.jwt.claim.sub', '${uid}', false), set_config('request.jwt.claims', '${claims}', false) \\g /dev/null
set role ${state.user ? "authenticated" : "anon"};
${TABLES.has(name) ? `select coalesce(jsonb_agg(to_jsonb(x)), '[]') from ${call} x;` : `select to_jsonb(${call});`}`);
        return { data: out ? JSON.parse(out) : null, error: null };
      } catch (e) {
        const m = /ERROR:\s+(\w{5}):\s*(.*)/.exec((e as Error).message);
        return { data: null, error: { code: m?.[1] ?? "XX000", message: m?.[2] ?? (e as Error).message } };
      }
    },
  };
}

type Pay = { id: number; status: string; external_reference: string; transaction_amount: number; currency_id: string; live_mode: boolean; transaction_amount_refunded: number; date_last_updated: string; date_created: string; date_approved: string | null;
  payment_type_id: string; status_detail: string; fee_details: { amount: number; fee_payer: string }[]; transaction_details: { net_received_amount: number } };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
export class FakeMercadoPago {
  payments = new Map<string, Pay>(); preferences = new Map<string, { id: string; init_point: string; body: { items: { unit_price: number }[]; external_reference: string } }>(); refunds = new Map<string, { id: number; status: string }>();
  down = false; loseRefundAnswer = false; private clock = Date.now();
  constructor(private next = 900000001) {}
  private now() { return new Date((this.clock = Math.max(Date.now(), this.clock + 1))).toISOString(); }
  pay(orderId: string, amount: number, status = "approved", extra: Partial<Pay> = {}): string {
    const id = this.next++, t = this.now();
    this.payments.set(String(id), { id, status, external_reference: orderId, transaction_amount: amount, currency_id: "CLP", live_mode: true, transaction_amount_refunded: 0, date_last_updated: t, date_created: t, date_approved: status === "approved" ? t : null,
      payment_type_id: "debit_card", status_detail: "x", fee_details: [{ amount: 1200, fee_payer: "collector" }], transaction_details: { net_received_amount: amount - 1200 }, ...extra });
    return String(id);
  }
  set(id: string, change: Partial<Pay>) { this.payments.set(id, { ...this.payments.get(id)!, ...change, date_last_updated: this.now() }); }
  fetch = async (input: string | URL | Request, init: RequestInit = {}): Promise<Response> => {
    const path = new URL(String(input)).pathname, key = new Headers(init.headers).get("X-Idempotency-Key") ?? "";
    if (this.down) return json({}, 503);
    if (path === "/checkout/preferences") {
      if (!this.preferences.has(key)) this.preferences.set(key, { id: `pref-${this.preferences.size + 1}`, init_point: `https://www.mercadopago.cl/checkout?pref=${this.preferences.size + 1}`, body: JSON.parse(String(init.body)) });
      return json(this.preferences.get(key));
    }
    const m = /^\/v1\/payments\/(\d+)(\/refunds)?$/.exec(path), p = m && this.payments.get(m[1]);
    if (!p) return json({}, 404);
    if (!m![2]) return json(p);
    if (!this.refunds.has(key)) {
      const amount = JSON.parse(String(init.body)).amount as number, back = p.transaction_amount_refunded + amount;
      if (back > p.transaction_amount) return json({ message: "amount too high" }, 400);
      this.refunds.set(key, { id: this.refunds.size + 1, status: "approved" });
      this.set(m![1], { transaction_amount_refunded: back, status: back === p.transaction_amount ? "refunded" : "approved" });
    }
    if (this.loseRefundAnswer) { this.loseRefundAnswer = false; throw new TypeError("fetch failed"); }
    return json(this.refunds.get(key));
  };
}
export function signedNotice(id: string, secret: string, request = crypto.randomUUID()): Request {
  const ts = String(Math.floor(Date.now() / 1000)), v1 = createHmac("sha256", secret).update(`id:${id};request-id:${request};ts:${ts};`).digest("hex");
  return new Request(`https://tienda.invalid/api/pagos/mercadopago?data.id=${id}&type=payment`, { method: "POST", headers: { "Content-Type": "application/json", "x-request-id": request, "x-signature": `ts=${ts},v1=${v1}` }, body: JSON.stringify({ type: "payment", data: { id } }) });
}
