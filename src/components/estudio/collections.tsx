"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import type { Collection } from "@/lib/site-content/types";

/** Cuatro puertas al catálogo. En pantallas anchas, la que miras se abre y las demás se recogen. */
export function Collections({ items }: { items: Collection[] }) {
  const [open, setOpen] = useState(0);
  return (
    <ul className="co">
      {items.map((c, n) => (
        <li key={c.slug} className={n === open ? "is-open" : ""} onPointerEnter={(e) => { if (e.pointerType === "mouse") setOpen(n); }}>
          <Link href={c.href} onFocus={() => setOpen(n)}>
            <Image src={c.cover.src} alt="" fill sizes="(max-width: 760px) 92vw, 52vw" style={{ objectPosition: `${c.cover.focal[0]}% ${c.cover.focal[1]}%` }} />
            <span className="co-text"><strong>{c.title}</strong><span>{c.text}</span></span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
