import type { WordMode } from "@/lib/live/types";

export interface Sponsor {
  name: string;
  /** Logo tal cual lo entregó el patrocinador (no se recorta ni se recolorea). null = aún no llega. */
  logo: string | null;
  width: number;
  height: number;
  /** Fondo de la tarjeta donde va el logo, para que se lea bien. */
  background: string;
  /** Imagen de la promoción que se abre en el proyector al tocar el logo. */
  promo?: string;
}

/** Cada dinámica tiene su patrocinador; su logo debe verse siempre en pantalla. */
export const SPONSORS: Record<WordMode, Sponsor> = {
  frente: { name: "Declarando Renta 210", logo: "/sponsors/dr210.png", width: 740, height: 740, background: "#FFFFFF" },
  ahorcadito: { name: "Alegra", logo: "/sponsors/alegra.png", width: 348, height: 99, background: "#FFFFFF" },
  duelo: {
    name: "Editorial Nueva Legislación",
    logo: "/sponsors/nueva-legislacion.png",
    width: 999,
    height: 507,
    background: "#FFFFFF",
    promo: "/sponsors/promo-nueva-legislacion.jpg",
  },
  tingo: { name: "Kontalid", logo: "/sponsors/kontalid.png", width: 1046, height: 649, background: "#FFFFFF" },
};
