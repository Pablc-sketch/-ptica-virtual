import { DEFAULT_CONTENT } from "./default";
import type { SiteContent } from "./types";

export type { Break, Media, Scene, SiteContent } from "./types";
/** Hoy entrega el contenido de respaldo. El panel lo reemplaza por la última versión publicada. */
export const getSiteContent = async (): Promise<SiteContent> => DEFAULT_CONTENT;
