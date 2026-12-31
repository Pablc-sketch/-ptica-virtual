"use client";
import { toggleFavorite, useFavorites } from "@/lib/local-store";

export function FavButton({ id, name, className = "pv-fav" }: { id: string; name: string; className?: string }) {
  const on = useFavorites().includes(id);
  return (
    <button type="button" className={className} aria-pressed={on} aria-label={on ? `Quitar ${name} de favoritos` : `Guardar ${name} en favoritos`} onClick={() => toggleFavorite(id)}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.3 4.7 13a4.8 4.8 0 0 1 6.8-6.8l.5.5.5-.5A4.8 4.8 0 0 1 19.3 13z" /></svg>
    </button>
  );
}
