import Link from "next/link";

export default function NotFound() {
  return <main className="st"><div className="wrap ct-none"><h1 className="nf">Esta página no está</h1><p>Puede que el marco ya no se venda o que el enlace esté cortado.</p><Link href="/marcos" className="btn-solid">Ver los marcos</Link></div></main>;
}
