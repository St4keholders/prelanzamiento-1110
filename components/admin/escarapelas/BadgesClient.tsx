"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { SquirrelFigure } from "@/components/teams/SquirrelFigure";

export interface Badge {
  id: string;
  name: string;
  fullName: string;
  squirrel: string;
  color: string;
  table: number;
  teamName: string;
}

/** Carnet vertical 5,4 × 8,6 cm: 3 × 3 = 9 por hoja carta. */
const PER_PAGE = 9;
const STORAGE_KEY = "escarapelas-nombres";

function loadNames(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Record<string, string>;
  } catch {
    return {};
  }
}

function nameSize(name: string): string {
  if (name.length <= 14) return "5.6mm";
  if (name.length <= 19) return "4.8mm";
  return "4mm";
}

export function BadgesClient({ badges }: { badges: Badge[] }) {
  const [table, setTable] = useState<number | "all">("all");
  const [query, setQuery] = useState("");
  const [names, setNames] = useState<Record<string, string>>({});

  useEffect(() => {
    // Las correcciones de nombre se guardan en este navegador para no perderlas al recargar.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNames(loadNames());
  }, []);

  function rename(id: string, value: string) {
    const next = { ...names, [id]: value.trim() };
    setNames(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* sin almacenamiento: la corrección dura hasta recargar */
    }
  }

  const tables = useMemo(() => [...new Set(badges.map((b) => b.table))].sort((a, b) => a - b), [badges]);
  const shown = useMemo(() => {
    const q = query.trim().toLocaleLowerCase("es-CO");
    return badges.filter(
      (b) =>
        (table === "all" || b.table === table) &&
        (!q || b.fullName.toLocaleLowerCase("es-CO").includes(q) || (names[b.id] ?? "").toLocaleLowerCase("es-CO").includes(q)),
    );
  }, [badges, table, query, names]);

  const pages: Badge[][] = [];
  for (let i = 0; i < shown.length; i += PER_PAGE) pages.push(shown.slice(i, i + PER_PAGE));

  return (
    <div className="min-h-dvh bg-[#e9e4dc] print:bg-white">
      <style>{`
        @page { size: letter; margin: 0; }
        @media print {
          html, body { background: #fff !important; }
          .badge-sheet { box-shadow: none !important; margin: 0 !important; }
        }
        .badge-sheet, .badge-sheet * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      `}</style>

      <div className="sticky top-0 z-10 border-b border-line bg-white/95 px-4 py-3 shadow-soft backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-3">
          <Link href="/admin/mesas" className="text-sm font-bold text-primary underline">
            ← Volver a Mesas
          </Link>
          <h1 className="font-display text-lg font-extrabold text-primary-dark">Escarapelas</h1>
          <select
            value={table}
            onChange={(e) => setTable(e.target.value === "all" ? "all" : Number(e.target.value))}
            className="rounded-xl border border-line bg-white px-3 py-2 text-sm font-bold"
            aria-label="Filtrar por mesa"
          >
            <option value="all">Todas las mesas</option>
            {tables.map((t) => (
              <option key={t} value={t}>
                Mesa {t}
              </option>
            ))}
          </select>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar persona…"
            className="w-48 rounded-xl border border-line bg-white px-3 py-2 text-sm"
          />
          <span className="text-sm text-muted">
            {shown.length} escarapelas · {pages.length} {pages.length === 1 ? "hoja" : "hojas"}
          </span>
          <button
            onClick={() => window.print()}
            disabled={shown.length === 0}
            className="ml-auto rounded-xl bg-cta px-4 py-2 text-sm font-extrabold text-white disabled:opacity-40"
          >
            🖨 Imprimir o guardar PDF
          </button>
        </div>
        <p className="mx-auto mt-2 max-w-5xl text-xs text-muted">
          Toca un nombre para corregirlo antes de imprimir. En la ventana de impresión: tamaño <b>Carta</b>, márgenes{" "}
          <b>Ninguno</b>, escala <b>100 %</b> y <b>Gráficos de fondo</b> activado. Para el PDF, elige “Guardar como PDF”.
        </p>
      </div>

      {shown.length === 0 && <p className="p-10 text-center text-sm text-muted print:hidden">No hay personas con ese filtro.</p>}

      <div className="flex flex-col items-center gap-6 py-6 print:block print:p-0">
        {pages.map((page, p) => (
          <section
            key={p}
            className="badge-sheet grid bg-white shadow-soft"
            style={{
              width: "215.9mm",
              height: "279.4mm",
              gridTemplateColumns: "repeat(3, 54mm)",
              gridAutoRows: "86mm",
              justifyContent: "center",
              alignContent: "center",
              breakAfter: p < pages.length - 1 ? "page" : "auto",
              overflow: "hidden",
            }}
          >
            {page.map((b) => (
              <BadgeCard key={b.id} badge={b} name={names[b.id] || b.name} onRename={(v) => rename(b.id, v)} />
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}

function BadgeCard({ badge, name, onRename }: { badge: Badge; name: string; onRename: (value: string) => void }) {
  return (
    <article
      className="relative overflow-hidden"
      style={{ width: "54mm", height: "86mm", outline: "0.2mm dashed #b9b1a6", outlineOffset: "-0.1mm" }}
    >
      <ForestFrame />

      <header className="absolute inset-x-0 top-[2.6mm] text-center leading-none text-[#FFF4E0]">
        <p className="font-display font-extrabold uppercase tracking-[0.06em]" style={{ fontSize: "2.9mm" }}>
          La Liga de las Ardillas
        </p>
        <p className="font-bold opacity-85" style={{ fontSize: "1.9mm", marginTop: "0.8mm" }}>
          Lanzamiento 11Diez
        </p>
      </header>

      <div className="absolute inset-x-0 flex justify-center [&>svg]:h-full [&>svg]:w-auto" style={{ top: "17mm", height: "46mm" }}>
        <SquirrelFigure look={badge.squirrel} color={badge.color} size={160} />
      </div>

      <div className="absolute flex items-center justify-center" style={{ left: "5mm", right: "5mm", top: "65.6mm", height: "10.2mm" }}>
        <p
          contentEditable
          suppressContentEditableWarning
          spellCheck={false}
          onBlur={(e) => onRename(e.currentTarget.textContent ?? "")}
          className="w-full text-center font-display font-extrabold leading-[1.02] text-[#FFF4E0] outline-none focus:bg-black/20 print:focus:bg-transparent"
          style={{ fontSize: nameSize(name), textShadow: "0 0.3mm 0 #5a3015" }}
          title="Toca para corregir el nombre"
        >
          {name}
        </p>
      </div>

      <p
        className="absolute inset-x-0 text-center font-bold uppercase tracking-[0.12em] text-[#EAF3D9]"
        style={{ bottom: "3.2mm", fontSize: "1.7mm" }}
      >
        Medellín · 5 de diciembre
      </p>
    </article>
  );
}

/** Pinito: triángulos apilados centrados en x con la base en y. */
function pine(x: number, y: number, h: number, fill: string, key: string) {
  const w = h * 0.42;
  return (
    <g key={key} fill={fill}>
      <rect x={x - h * 0.03} y={y - h * 0.12} width={h * 0.06} height={h * 0.14} fill="#6B3A1E" />
      <path d={`M${x} ${y - h} L${x + w * 0.62} ${y - h * 0.55} L${x - w * 0.62} ${y - h * 0.55} Z`} />
      <path d={`M${x} ${y - h * 0.78} L${x + w * 0.82} ${y - h * 0.3} L${x - w * 0.82} ${y - h * 0.3} Z`} />
      <path d={`M${x} ${y - h * 0.55} L${x + w} ${y - h * 0.08} L${x - w} ${y - h * 0.08} Z`} />
    </g>
  );
}

function acorn(x: number, y: number, s: number, key: string) {
  return (
    <g key={key} transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M0 -26 V-8" stroke="#4A2A12" strokeWidth="3" />
      <ellipse cx="0" cy="10" rx="11" ry="14" fill="#C98A45" />
      <ellipse cx="-3" cy="7" rx="3" ry="6" fill="#E3B072" opacity="0.8" />
      <path d="M-14 0 Q0 -14 14 0 Q14 4 0 4 Q-14 4 -14 0 Z" fill="#6B3A1E" />
      <path d="M-9 -1 L-5 -5 M-2 -2 L2 -6 M5 -1 L8 -4" stroke="#8F5129" strokeWidth="1.6" />
      <path d="M0 -8 V-12" stroke="#4A2A12" strokeWidth="3" strokeLinecap="round" />
    </g>
  );
}

function mushroom(x: number, y: number, s: number, key: string) {
  return (
    <g key={key} transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-6 0 Q-7 -14 -4 -18 H4 Q7 -14 6 0 Z" fill="#FFF4E0" />
      <path d="M-20 -16 Q0 -42 20 -16 Q0 -10 -20 -16 Z" fill="#D9442F" />
      <circle cx="-8" cy="-22" r="3" fill="#FFF4E0" />
      <circle cx="4" cy="-27" r="3.4" fill="#FFF4E0" />
      <circle cx="11" cy="-19" r="2.4" fill="#FFF4E0" />
    </g>
  );
}

function leaf(x: number, y: number, r: number, fill: string, key: string) {
  return (
    <path
      key={key}
      transform={`translate(${x} ${y}) rotate(${r})`}
      d="M0 0 Q14 -12 30 0 Q14 12 0 0 Z M2 0 H26"
      fill={fill}
      stroke="#2E4A1E"
      strokeWidth="1.2"
    />
  );
}

/** Marco "bosque 11Diez" en unidades de 0,1 mm (540 × 860 = 54 × 86 mm). */
function ForestFrame() {
  const scallops = Array.from({ length: 12 }, (_, i) => i * 48 + 6);
  return (
    <svg viewBox="0 0 540 860" className="absolute inset-0 h-full w-full" aria-hidden>
      <defs>
        <linearGradient id="bf-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#F4F8E8" />
          <stop offset="1" stopColor="#D6E8B8" />
        </linearGradient>
        <linearGradient id="bf-wood" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#B9733A" />
          <stop offset="1" stopColor="#8F5129" />
        </linearGradient>
      </defs>

      {/* cielo */}
      <rect width="540" height="860" fill="url(#bf-sky)" />
      {/* rayos de sol suaves */}
      <g fill="#FFFFFF" opacity="0.35">
        <path d="M270 120 L180 620 L240 620 Z" />
        <path d="M270 120 L330 620 L400 620 Z" />
      </g>

      {/* pinos del fondo */}
      {[40, 110, 430, 500, 175, 365].map((x, i) => pine(x, 600, 190 + (i % 3) * 30, "#B5CF8C", `f${i}`))}
      {/* pinos de adelante */}
      {[18, 85, 455, 522].map((x, i) => pine(x, 640, 250 + (i % 2) * 40, "#6E9A3A", `n${i}`))}

      {/* suelo del claro */}
      <path d="M0 620 Q140 585 270 600 Q400 615 540 585 V860 H0 Z" fill="#8FB04A" />
      <g stroke="#5C7F2E" strokeWidth="3" strokeLinecap="round">
        {[60, 120, 200, 340, 420, 480].map((x) => (
          <path key={x} d={`M${x} 612 l-6 -14 M${x} 612 l0 -18 M${x} 612 l6 -14`} />
        ))}
      </g>
      {mushroom(78, 640, 1.1, "m1")}
      {mushroom(104, 646, 0.7, "m2")}
      {mushroom(462, 636, 0.9, "m3")}

      {/* letrero de madera con el nombre */}
      <path d="M150 760 V800 M390 760 V800" stroke="#6B3A1E" strokeWidth="14" strokeLinecap="round" />
      <rect x="36" y="650" width="468" height="112" rx="16" fill="url(#bf-wood)" stroke="#5A3015" strokeWidth="6" />
      <g stroke="#7A4420" strokeWidth="2.4" opacity="0.55" fill="none" strokeLinecap="round">
        <path d="M60 676 Q200 668 330 678 T480 672" />
        <path d="M58 708 Q170 716 300 706 T484 712" />
        <path d="M62 740 Q220 732 360 742 T478 736" />
      </g>
      {[[56, 670], [484, 670], [56, 742], [484, 742]].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="5" fill="#3A2210" />
      ))}

      {/* suelo de abajo */}
      <path d="M0 790 Q270 770 540 790 V860 H0 Z" fill="#4F7A2A" />

      {/* dosel de hojas arriba */}
      <rect width="540" height="118" fill="#2E4A1E" />
      {scallops.map((x, i) => (
        <circle key={x} cx={x + 18} cy={118} r="30" fill={i % 2 ? "#3F6B27" : "#2E4A1E"} />
      ))}
      {leaf(14, 150, 40, "#5C9A3A", "l1")}
      {leaf(40, 142, 70, "#8FA83A", "l2")}
      {leaf(526, 150, 140, "#5C9A3A", "l3")}
      {leaf(500, 142, 110, "#8FA83A", "l4")}
      {acorn(70, 178, 1.15, "a1")}
      {acorn(474, 186, 1, "a2")}
      {acorn(118, 160, 0.75, "a3")}

      {/* borde */}
      <rect x="7" y="7" width="526" height="846" rx="22" fill="none" stroke="#263E1A" strokeWidth="14" />
      <rect x="17" y="17" width="506" height="826" rx="14" fill="none" stroke="#C08A12" strokeWidth="2.5" opacity="0.8" />
    </svg>
  );
}
