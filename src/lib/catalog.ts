import { createClient as anonClient } from "@supabase/supabase-js";
import { cacheLife, cacheTag } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { adapt, type Row } from "@/lib/catalog-adapt";
import type { CatalogProduct } from "@/lib/catalog-types";

export { publicStorageUrl } from "@/lib/catalog-adapt";
export type { CatalogImage, CatalogProduct } from "@/lib/catalog-types";

// Marcos fuera de la tienda por su parecido con diseños de marcas registradas.
const WITHHELD = new Set(["sol-palazzo", "sol-havana"]);
// Con adornos en la bisagra o el puente que la óptica todavía debe decidir: se venden, pero no abren el catálogo ni van en portada.
const LAST = new Set(["sol-leone", "sol-cannes", "sol-monaco", "sol-amalfi", "sol-pantera", "sol-sicilia"]);
const sellable = (p: CatalogProduct) => p.images.length > 0 && !WITHHELD.has(p.slug);

export const CATALOG_TAG = "catalogo";
const SELECT =
  "id, slug, name, description, price_clp, pair_base_price_clp, is_sample, use, frame_shape, material, color, gender, lens_width_mm, bridge_mm, temple_mm, " +
  "brands(name), product_images(path, alt, position, verified, kind, variant_id, view), product_models(glb_path, verified), " +
  "product_variants(id, color_name, color_hex, color_hex_2, position, status)";

export type ProductSeoRow = { title: string | null; description: string | null; sort_order: number | null };
/** Orden y textos para Google que se editan en el panel. Sin esa tabla en la base, queda vacío y nada cambia. */
export async function getProductSeo(): Promise<Record<string, ProductSeoRow>> {
  "use cache";
  cacheLife("minutes"); cacheTag("catalogo-seo");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return {};
  try {
    const { data } = await anonClient(url, key, { auth: { persistSession: false } }).from("product_seo").select("product_id, title, description, sort_order").limit(500).abortSignal(AbortSignal.timeout(4000));
    return Object.fromEntries((data ?? []).map((r) => [r.product_id as string, { title: r.title, description: r.description, sort_order: r.sort_order }]));
  } catch { return {}; }
}
/** El catálogo es igual para todos, así que se lee sin sesión y se guarda por minutos: la página sale lista desde el servidor. */
const reader = () => anonClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
export async function getPublishedProducts(): Promise<CatalogProduct[]> {
  "use cache";
  cacheLife("minutes"); cacheTag(CATALOG_TAG);
  const { data, error } = await reader()
    .from("products")
    .select(SELECT)
    .eq("status", "published")
    .order("created_at", { ascending: false })
    .limit(200)
    .abortSignal(AbortSignal.timeout(8000))
    .overrideTypes<Row[], { merge: false }>();
  if (error) throw new Error("catalog_unavailable");
  const seo = await getProductSeo(), at = (p: CatalogProduct) => seo[p.id]?.sort_order ?? (LAST.has(p.slug) ? Infinity : Number.MAX_SAFE_INTEGER);
  return (data ?? []).map(adapt).filter(sellable).sort((a, b) => (at(a) === at(b) ? 0 : at(a) - at(b)));
}

// Comparison requests only the chosen published rows, never the entire catalogue.
export async function getComparisonProducts(ids: string[]): Promise<CatalogProduct[]> {
  const supabase = await createClient();
  const {data,error} = await supabase.from("products").select(SELECT).eq("status","published").in("id",ids).limit(3).overrideTypes<Row[], {merge:false}>();
  if (error) throw new Error("catalog_unavailable");
  return (data ?? []).map(adapt).filter(sellable);
}

export async function getPublishedProduct(slug: string): Promise<CatalogProduct | null> {
  "use cache";
  cacheLife("minutes"); cacheTag(CATALOG_TAG);
  const { data, error } = await reader()
    .from("products")
    .select(SELECT)
    .eq("status", "published")
    .eq("slug", slug)
    .maybeSingle()
    .overrideTypes<Row, { merge: false }>();
  if (error) throw new Error("catalog_unavailable");
  if (!data) return null;
  const p = adapt(data);
  return sellable(p) ? p : null;
}

// Conserva los enlaces antiguos cuando una variante pasa a una publicación propia.
export async function getPublishedVariantProductSlug(id:string):Promise<string|null>{
  if(!/^[0-9a-f-]{36}$/i.test(id))return null;
  const supabase=await createClient();
  const {data,error}=await supabase.from('product_variants').select('products!inner(slug,status)').eq('id',id).eq('status','published').eq('products.status','published').maybeSingle().overrideTypes<{products:{slug:string}},{merge:false}>();
  return error?null:data?.products.slug??null;
}
