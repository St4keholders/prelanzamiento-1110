"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { SquirrelFigure } from "@/components/teams/SquirrelFigure";
import { SPONSORS } from "@/lib/live/sponsors";
import { WORD_MODES } from "@/lib/live/types";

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
      className="relative flex flex-col overflow-hidden bg-white"
      style={{ width: "54mm", height: "86mm", outline: "0.2mm dashed #b9b1a6", outlineOffset: "-0.1mm" }}
    >
      <header className="flex items-center gap-[1.6mm] bg-primary-dark px-[2.4mm]" style={{ height: "11mm", paddingTop: "1mm" }}>
        <Image src="/logo.png" alt="" width={64} height={64} className="h-[7mm] w-[7mm] rounded-full bg-white" />
        <div className="leading-none text-white">
          <p className="font-display font-extrabold uppercase" style={{ fontSize: "2.5mm" }}>
            La Liga de las Ardillas
          </p>
          <p className="font-bold opacity-80" style={{ fontSize: "1.9mm", marginTop: "0.6mm" }}>
            Lanzamiento 11Diez · 5 dic
          </p>
        </div>
      </header>

      <div className="flex items-end justify-center" style={{ height: "45mm", background: `${badge.color}1f` }}>
        <div className="flex h-[43mm] items-end [&>svg]:h-full [&>svg]:w-auto">
          <SquirrelFigure look={badge.squirrel} color={badge.color} size={160} />
        </div>
      </div>

      <div className="flex items-center justify-center px-[2mm]" style={{ height: "15mm", borderTop: `1mm solid ${badge.color}` }}>
        <p
          contentEditable
          suppressContentEditableWarning
          spellCheck={false}
          onBlur={(e) => onRename(e.currentTarget.textContent ?? "")}
          className="w-full text-center font-display font-extrabold leading-[1.05] text-primary-dark outline-none focus:bg-warm print:focus:bg-transparent"
          style={{ fontSize: nameSize(name) }}
          title="Toca para corregir el nombre"
        >
          {name}
        </p>
      </div>

      <footer className="mt-auto flex flex-col items-center px-[1.5mm] pb-[1.5mm]" style={{ height: "15mm" }}>
        <p className="font-bold uppercase tracking-wider text-muted" style={{ fontSize: "1.6mm" }}>
          Patrocinan
        </p>
        <div className="mt-[0.6mm] grid w-full flex-1 grid-cols-4 gap-[1mm]">
          {WORD_MODES.map((m) => {
            const s = SPONSORS[m];
            return (
              <div
                key={m}
                className="flex items-center justify-center overflow-hidden rounded-[0.8mm]"
                style={{ background: s.background }}
              >
                {s.logo ? (
                  <Image src={s.logo} alt={s.name} width={s.width} height={s.height} unoptimized className="h-full w-full object-contain" />
                ) : (
                  <span className="font-display font-extrabold text-white" style={{ fontSize: "2mm" }}>
                    {s.name}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </footer>
    </article>
  );
}
