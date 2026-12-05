import type { WordMode } from "@/lib/live/types";

export type SponsorPromo =
  | { kind: "image"; src: string }
  | { kind: "dr210" }
  /** Video a pantalla completa y, al terminar, el afiche con el QR. */
  | { kind: "video"; video: string; poster: string; posterWidth: number; posterHeight: number }
  /** code: cupón de descuento; null = aún no llega (la lámina deja el espacio). */
  | { kind: "kontalid"; code: string | null }
  /** Varias imágenes lado a lado y un QR. */
  | { kind: "gallery"; images: { src: string; width: number; height: number }[]; qr: string; qrLabel: string };

export interface Sponsor {
  name: string;
  /** Logo tal cual lo entregó el patrocinador (no se recorta ni se recolorea). null = aún no llega. */
  logo: string | null;
  width: number;
  height: number;
  /** Fondo de la tarjeta donde va el logo, para que se lea bien. */
  background: string;
  /** Promoción que se abre en el proyector al tocar el logo: una imagen o una lámina hecha en la app. */
  promo?: SponsorPromo;
}

/** Cada dinámica tiene su patrocinador; su logo debe verse siempre en pantalla. */
export const SPONSORS: Record<WordMode, Sponsor> = {
  frente: {
    name: "Declarando Renta 210",
    logo: "/sponsors/dr210.png",
    width: 740,
    height: 740,
    background: "#FFFFFF",
    promo: { kind: "dr210" },
  },
  ahorcadito: {
    name: "Alegra",
    logo: "/sponsors/alegra.png",
    width: 348,
    height: 99,
    background: "#FFFFFF",
    promo: {
      kind: "video",
      video: "/sponsors/alegra-video.mp4",
      poster: "/sponsors/alegra-afiche.png",
      posterWidth: 1080,
      posterHeight: 1350,
    },
  },
  duelo: {
    name: "Editorial Nueva Legislación",
    logo: "/sponsors/nueva-legislacion.png",
    width: 999,
    height: 507,
    background: "#FFFFFF",
    promo: { kind: "image", src: "/sponsors/promo-nueva-legislacion.jpg" },
  },
  tingo: {
    name: "Kontalid",
    logo: "/sponsors/kontalid.png",
    width: 1046,
    height: 649,
    background: "#FFFFFF",
    promo: { kind: "kontalid", code: "11Diez20" },
  },
};

/** El local que nos recibe: solo aparece en la pantalla de espera. */
export const VENUE: Sponsor = {
  name: "Dogstar",
  logo: "/sponsors/dogstar.jpg",
  width: 1280,
  height: 1091,
  background: "#000000",
  promo: {
    kind: "gallery",
    images: [
      { src: "/sponsors/dogstar-hotdogs.jpg", width: 750, height: 1334 },
      { src: "/sponsors/dogstar-cocteles.jpg", width: 750, height: 1334 },
      { src: "/sponsors/dogstar-retronimo.jpg", width: 659, height: 817 },
    ],
    qr: "/sponsors/dogstar-qr.png",
    qrLabel: "@dogstarmed",
  },
};
