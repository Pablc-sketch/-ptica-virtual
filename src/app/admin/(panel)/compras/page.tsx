import { permanentRedirect } from "next/navigation";
// La sección ahora se llama Pedidos.
export default function ComprasPage() { permanentRedirect("/admin/pedidos"); }
