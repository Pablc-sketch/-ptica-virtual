import type { Metadata } from "next";
import { Suspense } from "react";
import {redirect} from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/session";
import { DeletePrescriptionButton } from "@/components/delete-prescription-button";
import { CLIENT_LABEL, isReviewStatus } from "@/lib/prescription-review";
import { deleteAddress, signIn, signOut, signUp } from "./actions";
import { AddressForm } from "@/components/address-form";
import { formatAddress } from "@/lib/addresses";
import { PrescriptionUpload } from "@/components/prescription-upload";
import { OpenPrescriptionButton } from "@/components/open-prescription-button";
import Link from "next/link";
import { clp } from "@/lib/format";
import { describeOrder } from "@/lib/checkout/order-view";
import {parsePrescriptionContext,accountReturnPath,type PrescriptionContext} from '@/lib/prescription-context';

export const metadata: Metadata = { title: "Mi cuenta", robots: { index: false } };

const ERRORS: Record<string, string> = {
  credenciales: "Correo o contraseña incorrectos.",
  email: "Escribe un correo válido.",
  clave: "La contraseña debe tener entre 10 y 72 caracteres.",
  registro: "No pudimos crear la cuenta. Revisa los datos o intenta con otro correo.",
};

type AccountQuery={ error?: string; aviso?: string; modo?: string; reemplazar?: string; marco?:string;tratamiento?:string;uso?:string;tipo?:string;volver?:string;direccion?:string;campo?:string};
type SP = Promise<AccountQuery>;
const returnPath=(q:AccountQuery)=>q.volver==='cotizar'?'/cotizar':accountReturnPath('/mi-cuenta?'+new URLSearchParams(Object.entries(q).filter((entry):entry is [string,string]=>typeof entry[1]==='string')).toString());

async function AuthForms({ searchParams }: { searchParams: SP }) {
  const query=await searchParams;
  const { error, aviso, modo } = query;
  const back=returnPath(query);
  const registro = modo === "registro";
  return (
    <div className="max-w-md">
      <p className="mb-6 text-muted">
        No necesitas cuenta para explorar los marcos. La cuenta sirve para enviar tu receta de forma privada y verla después.
      </p>
      {aviso === "registro" && (
        <p role="status" className="mb-4 border border-line bg-sage/50 p-3 text-sm">
          Registro recibido. Si el sistema de acceso pide confirmar tu correo, hazlo y luego ingresa aquí.
        </p>
      )}
      {error && <p role="alert" className="mb-4 text-sm text-red-700">{ERRORS[error] ?? "Ocurrió un problema."}</p>}
      <h2 className="mb-3 text-2xl">{registro ? "Crear cuenta" : "Ingresar"}</h2>
      <form action={registro ? signUp : signIn} className="flex flex-col gap-3">
        <input type="hidden" name="return_to" value={back}/>
        <label>Correo<input name="email" type="email" required autoComplete="email" className="field mt-1" /></label>
        <label>
          Contraseña
          <input name="password" type="password" required minLength={registro ? 10 : 1} maxLength={72}
            autoComplete={registro ? "new-password" : "current-password"} className="field mt-1" />
        </label>
        {registro && <p className="-mt-1 text-xs text-muted">Mínimo 10 caracteres.</p>}
        <button className="btn">{registro ? "Crear cuenta" : "Ingresar"}</button>
      </form>
      <p className="mt-4 text-sm">
        {registro ? (
          <>¿Ya tienes cuenta? <Link href={back} className="underline">Ingresar</Link></>
        ) : (
          <>¿Primera vez? <Link href={back+(back.includes('?')?'&':'?')+'modo=registro'} className="underline">Crear cuenta</Link></>
        )}
      </p>
    </div>
  );
}

async function Account({ userId, email, query }: { userId: string; email: string | undefined; query:AccountQuery }) {
  const replacement=query.reemplazar;
  const supabase = await createClient();
  // Filtro explícito de dueño: un administrador ve todas las filas por RLS, pero aquí solo van las suyas.
  const [{ data: rx, error: rxErr }, { data: quotes, error: quotesErr }, { data: addresses, error: addrErr }] = await Promise.all([
    supabase.from("prescriptions").select("id, created_at, quote_id, status, status_changed_at, client_message, replaces_id, product_id, requested_treatment, requested_use, requested_family, products(name)").eq("user_id", userId).order("created_at", { ascending: false }).limit(50),
    supabase.from("quotes").select("id, created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(20),
    supabase.from("customer_addresses").select("id, recipient, phone, region, comuna, street, street_number, unit, is_default").eq("user_id", userId).order("created_at"),
  ]);
  const ADDRESS_NOTICE: Record<string, string> = { guardada: "Dirección guardada.", borrada: "Dirección eliminada.", tope: "Puedes guardar hasta 5 direcciones. Elimina una para agregar otra.", error: "No pudimos guardar la dirección. Inténtalo de nuevo.", revisar: "Revisa los datos de la dirección." };
  const quoteOpts = (quotes ?? []).map((q) => ({ id: q.id, label: `Cotización del ${new Date(q.created_at).toLocaleDateString("es-CL")}` }));
  const replacementRow = rx?.find((r) => r.id === replacement && r.status === "needs_new_file" && !rx.some((o) => o.replaces_id === r.id));
  const replacementReceived = !!replacement && rx?.some((r) => r.replaces_id === replacement);
  let opticalContext:(PrescriptionContext & {productName:string})|undefined;
  const replacementContextRow=rx?.find(r=>r.id===replacement);
  if(replacementContextRow){const original=parsePrescriptionContext(replacementContextRow);const product=Array.isArray(replacementContextRow.products)?replacementContextRow.products[0]:replacementContextRow.products;if(original&&product)opticalContext={...original,productName:product.name};}
  else if(query.marco){const {data:p}=await supabase.from('products').select('id,name').eq('slug',query.marco).eq('status','published').maybeSingle();if(p){const parsed=parsePrescriptionContext({product_id:p.id,requested_treatment:query.tratamiento,requested_use:query.uso,requested_family:query.tipo});if(parsed)opticalContext={...parsed,productName:p.name};}}
  return (
    <>
    <Suspense fallback={null}><Orders userId={userId} /></Suspense>
    <div className="grid gap-10 lg:grid-cols-2">
      <section aria-labelledby="enviar">
        <p className="mb-4 text-sm text-muted">Sesión iniciada como <strong>{email}</strong>.</p>
        <h2 id="enviar" className="mb-3 text-2xl">Enviar mi receta</h2>
        {quotesErr && <p role="alert" className="mb-3 text-sm text-red-700">No pudimos cargar tus cotizaciones; puedes enviar la receta sin asociarla.</p>}
        {replacement && !replacementRow && !replacementReceived && <p role="alert" className="mb-3 text-sm">Ese archivo ya no está esperando un reemplazo. Puedes enviar una receta nueva.</p>}
        {replacementReceived && <p role="status" className="mb-3 text-sm">El archivo de reemplazo ya fue recibido. Puedes verlo en Mis recetas.</p>}
        {replacementRow && <Link href="/mi-cuenta#enviar" className="mb-3 inline-flex min-h-11 items-center underline">Cancelar reemplazo</Link>}
        <PrescriptionUpload key={`${replacement??'new'}:${opticalContext?.product_id??''}:${opticalContext?.requested_treatment??''}:${opticalContext?.requested_family??''}:${opticalContext?.requested_use??''}`} quotes={quoteOpts} replacesId={replacementRow?.id} context={opticalContext}/>
        <form action={signOut} className="mt-6"><button className="btn btn-ghost">Cerrar sesión</button></form>
      </section>
      <section aria-labelledby="mis">
        <h2 id="mis" className="mb-3 text-2xl">Mis recetas</h2>
        {rxErr ? (
          <p role="alert" className="text-sm text-red-700">No pudimos cargar tus recetas en este momento. Intenta recargar la página.</p>
        ) : !rx?.length ? (
          <p className="text-muted">Aún no has enviado ninguna receta.</p>
        ) : (
          <ul className="divide-y divide-line border-y border-line">
            {rx.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span className="max-w-prose text-sm">
                  Enviada el {new Date(r.created_at).toLocaleString("es-CL")}
                  {r.requested_family && <span className="block text-xs text-muted">{(Array.isArray(r.products)?r.products[0]:r.products)?.name??'Marco seleccionado'} · {r.requested_family} · {r.requested_treatment} · {r.requested_family==='Multifocal'?'cerca y lejos':r.requested_use==='near'?'cerca':'lejos'}</span>}
                  {isReviewStatus(r.status) ? (
                    <>
                      <span className="block font-medium">{CLIENT_LABEL[r.status].title}</span>
                      <span className="block text-xs text-muted">{CLIENT_LABEL[r.status].detail}</span>
                      {r.status === "needs_new_file" && r.client_message && (
                        <span className="mt-1 block border-l-2 border-olive pl-2 text-sm">Motivo: {r.client_message}</span>
                      )}
                      {r.status === "needs_new_file" && (rx.some((o) => o.replaces_id === r.id)
                        ? <span className="block text-xs text-muted">Ya enviaste el archivo nuevo.</span>
                        : <Link href={`/mi-cuenta?reemplazar=${r.id}#enviar`} className="mt-1 inline-flex min-h-11 items-center text-sm underline">Subir un archivo nuevo</Link>)}
                    </>
                  ) : (
                    <span className="block text-xs text-muted">Pendiente de revisión por una persona</span>
                  )}
                </span>
                <span className="flex flex-wrap items-start gap-2">
                  <OpenPrescriptionButton id={r.id} />
                  <DeletePrescriptionButton
                    id={r.id}
                    warning={rx.some((o) => o.replaces_id === r.id)
                      // Borrar sigue permitido (privacidad); solo se avisa del contexto que se pierde. No se guardan copias del motivo.
                      ? "Esta receta ya tiene un archivo de reemplazo. Si la eliminas, también se borran su motivo y su historial, y el equipo dejará de ver qué archivo reemplazó el nuevo."
                      : r.replaces_id
                        ? "Este archivo reemplaza a uno anterior. Si lo eliminas, la receta anterior volverá a esperar un archivo nuevo."
                        : undefined}
                  />
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-4 text-xs text-muted">
          Los enlaces para abrir una receta duran 60 segundos. Solo tú y el equipo autorizado pueden verla. Puedes eliminarla cuando quieras.
        </p>
        <section id="direcciones" aria-labelledby="dir-title" className="mt-10 border-t border-line pt-6">
          <h2 id="dir-title" className="mb-3 text-2xl">Mis direcciones de despacho</h2>
          {query.direccion && ADDRESS_NOTICE[query.direccion] && <p role={query.direccion === "guardada" || query.direccion === "borrada" ? "status" : "alert"} className="mb-3 text-sm">{ADDRESS_NOTICE[query.direccion]}</p>}
          {addrErr ? <p role="alert" className="text-sm text-red-700">No pudimos cargar tus direcciones.</p> : addresses?.length ? (
            <ul className="mb-5 divide-y divide-line border-y border-line">
              {addresses.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                  <span><strong>{a.recipient}</strong>{a.is_default && <span className="text-muted"> · principal</span>}<span className="block text-muted">{formatAddress(a)} · {a.phone}</span></span>
                  <form action={deleteAddress.bind(null, a.id)}><button className="min-h-11 px-2 underline">Eliminar</button></form>
                </li>
              ))}
            </ul>
          ) : <p className="mb-4 text-sm text-muted">Aún no tienes direcciones. Agrega una para recibir tus lentes.</p>}
          {(addresses?.length ?? 0) < 5 && <details open={!addresses?.length}><summary className="cursor-pointer text-sm underline">Agregar dirección</summary><div className="mt-4"><AddressForm /></div></details>}
        </section>
      </section>
    </div>
    </>
  );
}

// Consulta aparte: si las compras no cargan, las recetas y direcciones siguen disponibles.
async function Orders({ userId }: { userId: string }) {
  const { data, error } = await (await createClient()).from("store_orders")
    .select("id, access_token, status, payment_state, cancel_reason, total_clp, refunded_clp, shipping_method, needs_prescription, prescription_id, product_name, created_at")
    .eq("user_id", userId).order("created_at", { ascending: false }).limit(30);
  if (error) return error.code === "42703" ? null : <p role="alert" className="mb-10 text-sm">No pudimos cargar tus pedidos. Recarga la página para intentarlo de nuevo.</p>;
  if (!data?.length) return null;
  return (
    <section id="pedidos" aria-labelledby="pedidos-t" className="mb-12">
      <h2 id="pedidos-t" className="mb-3 text-2xl">Mis pedidos</h2>
      <ul className="divide-y divide-line border-y border-line">
        {data.map((o) => (
          <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <span><strong>{o.product_name}</strong> · {clp(o.total_clp)}<span className="block text-sm text-muted">{describeOrder({ ...o, total: o.total_clp, refunded: o.refunded_clp, has_prescription: !!o.prescription_id }).title} · {new Date(o.created_at).toLocaleDateString("es-CL", { timeZone: "America/Santiago" })}</span></span>
            <Link className="btn btn-ghost" href={`/pedido/${o.id}?t=${o.access_token}`}>Ver pedido</Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

async function Content({ searchParams }: { searchParams: SP }) {
  const supabase = await createClient();
  const session = await getSession(supabase);
  if (session.status === "unavailable") {
    return (
      <div role="alert" className="max-w-md border border-line bg-white/60 p-6">
        <h2 className="text-2xl">No pudimos verificar tu sesión</h2>
        <p className="mt-2 text-muted">El servicio de acceso no respondió. No es un problema de tu cuenta: inténtalo de nuevo en un momento.</p>
        {/* Recarga completa a propósito: reintenta la consulta al servidor. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/mi-cuenta" className="btn mt-4">Reintentar</a>
      </div>
    );
  }
  if(session.status==='user'){const {data:admin,error}=await supabase.rpc('is_admin');if(error)throw new Error('admin_check_failed');if(admin)redirect('/admin');}
  return session.status === "user" ? <Account userId={session.user.id} email={session.user.email} query={await searchParams} /> : <AuthForms searchParams={searchParams} />;
}

export default function MiCuentaPage({ searchParams }: PageProps<"/mi-cuenta">) {
  return (
    <main className="container-page py-10 md:py-14">

      <h1 className="mb-8 text-[clamp(40px,6vw,72px)]">Mi cuenta</h1>
      <Suspense fallback={<p role="status" className="text-muted">Cargando…</p>}>
        <Content searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
