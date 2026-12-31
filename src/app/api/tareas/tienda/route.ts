import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { flushLentia } from "@/lib/lentia-store";
import { createClient } from "@/lib/supabase/server";

const hash = (v: string) => createHash("sha256").update(v).digest();
// Tarea programada: cierra compras vencidas y reintenta lo pendiente con Lentia. Repetirla no cambia nada.
export async function GET(request: Request) {
  const expected = process.env.CRON_SECRET, given = request.headers.get("authorization") ?? "";
  if (!expected || !process.env.PAYMENTS_SECRET) return NextResponse.json({ ok: false }, { status: 503 });
  if (!timingSafeEqual(hash(given), hash(`Bearer ${expected}`))) return NextResponse.json({ ok: false }, { status: 401 });
  const { data, error } = await (await createClient()).rpc("expire_checkouts", { p_secret: process.env.PAYMENTS_SECRET });
  if (error) { console.error("expire_checkouts_failed", error.code); return NextResponse.json({ ok: false }, { status: 503 }); }
  const lentia = await flushLentia(undefined, 20);
  return NextResponse.json({ ok: true, vencidas: data, lentia });
}
