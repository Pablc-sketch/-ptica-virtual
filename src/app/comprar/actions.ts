"use server";

import { redirect } from "next/navigation";
import { parseAddress } from "@/lib/addresses";
import { cleanText, formatName, normalizeMobile } from "@/lib/contact-format";
import { getCheckout } from "@/lib/checkout";
import { resolveDemo } from "@/lib/checkout/demo";
import { isDemo } from "@/lib/checkout/mode";
import { isUuid, onePerRx, parseCart } from "@/lib/checkout/pricing";
import { rxLines } from "@/lib/checkout/rx";
import { readRx } from "@/lib/checkout/rx-form";
import type { CheckoutResult, Contact } from "@/lib/checkout/types";

export type FieldName = "name" | "email" | "phone" | "region" | "comuna" | "street" | "street_number" | "unit" | "notes" | "shipping" | "acepto";
export type StartResult = CheckoutResult | { ok: false; field: FieldName } | { ok: false; rx: { key: string; why: "falta" | "archivo" | "permiso" } };
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Inicia la compra. La base crea el pedido, calcula el total, aparta el stock y solo entonces se abre el cobro por ese total. */
export async function startCheckout(form: FormData, rawItems: unknown, key: string, expectedTotalClp: number): Promise<StartResult> {
  const str = (k: string) => (typeof form.get(k) === "string" ? cleanText(String(form.get(k))) : "");
  const checkout = getCheckout(), items = onePerRx(parseCart(rawItems));
  if (!isUuid(key) || !items.length || !Number.isSafeInteger(expectedTotalClp)) return { ok: false, error: { code: "items" } };
  const read = await readRx(form, rxLines(items));
  if (!read.ok) return { ok: false, rx: { key: read.key, why: read.why } };
  const rate = (await checkout.rates()).find((r) => r.id === str("shipping"));
  if (!rate) return { ok: false, field: "shipping" };
  const name = formatName(str("name")), email = str("email").toLowerCase(), phone = normalizeMobile(str("phone"));
  if (name.length < 2 || name.length > 120) return { ok: false, field: "name" };
  if (!EMAIL.test(email) || email.length > 254) return { ok: false, field: "email" };
  if (!phone) return { ok: false, field: "phone" };
  let contact: Contact = { name, email, phone, region: "", comuna: "", street: "", street_number: "", unit: null, notes: str("notes").slice(0, 300) || null };
  if (rate.method === "despacho") {
    const a = parseAddress((k) => (k === "recipient" ? name : str(k)));
    if (!a.ok) return { ok: false, field: a.error as FieldName };
    contact = { name, email, phone: a.value.phone, region: a.value.region, comuna: a.value.comuna, street: a.value.street, street_number: a.value.street_number, unit: a.value.unit, notes: a.value.notes };
    if (rate.region && rate.region !== contact.region) return { ok: false, field: "shipping" };
  }
  if (form.get("acepto") !== "on") return { ok: false, field: "acepto" };
  return checkout.create({ key, items, contact, shippingId: rate.id, expectedTotalClp, rx: read.rx });
}

/** Botón del simulador. Solo existe en las vistas de prueba. */
export async function simulatePayment(id: string, token: string, status: "approved" | "rejected" | "pending") {
  if (!isDemo() || !isUuid(id) || !["approved", "rejected", "pending"].includes(status)) return;
  await resolveDemo(id, token, status);
  redirect(`/pedido/${id}?t=${encodeURIComponent(token)}`);
}
