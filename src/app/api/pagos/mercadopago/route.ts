import { after, NextResponse } from "next/server";
import { paymentsEnabled } from "@/lib/mercadopago";
import { syncPayment } from "@/lib/store-orders";
import { flushLentia } from "@/lib/lentia-store";
import {validMpWebhook} from '@/lib/mp-webhook';

// Aviso de Mercado Pago. No se confía en el cuerpo: solo se usa el id para consultar el pago a la API.
export async function POST(request: Request) {
  if (!paymentsEnabled()) return NextResponse.json({ ok: false }, { status: 503 });
  const url = new URL(request.url);
  const signedId=url.searchParams.get('data.id');
  if(!validMpWebhook(request.headers,signedId,process.env.MP_WEBHOOK_SECRET))return NextResponse.json({ok:false},{status:401});
  const rawBody: unknown = await request.json().catch(() => ({}));
  if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) return NextResponse.json({ok:false},{status:400});
  const body = rawBody as { type?: string; data?: { id?: string | number } };
  const type = body.type ?? url.searchParams.get("type") ?? url.searchParams.get("topic");
  const id = signedId!;
  if(body.data?.id!=null&&String(body.data.id)!==id)return NextResponse.json({ok:false},{status:401});
  if (type === "payment" && id) {
    const result = await syncPayment(id);
    if (result.kind === "retry") {
      console.error("mercadopago_sync_retry", result.reason);
      return NextResponse.json({ ok: false }, { status: 503 });
    }
    if (result.kind === "ignored" && result.reason === "amount_mismatch") console.warn("mercadopago_amount_mismatch");
    // El pago ya quedó guardado. Lentia va después de responder: si falla, la cola lo reintenta.
    if (result.kind === "synced") after(() => flushLentia(result.orderId).catch(() => console.error("lentia_flush_failed")));
  }
  return NextResponse.json({ ok: true });
}
