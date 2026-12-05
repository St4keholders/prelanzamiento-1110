"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { Flag } from "@/components/teams/Art";
import { SPONSORS, type Sponsor } from "@/lib/live/sponsors";
import type { LiveTimer, WordMode } from "@/lib/live/types";
import { colorHex, tableInfo } from "@/lib/teams-catalog";

/** Segundos que faltan del cronómetro, corrigiendo la diferencia con el reloj del servidor. */
export function useCountdown(timer: LiveTimer, offsetMs: number): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (timer.endsAt === null) return;
    const id = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(id);
  }, [timer.endsAt]);
  if (timer.endsAt === null) return null;
  return Math.max(0, Math.ceil((timer.endsAt - (now + offsetMs)) / 1000));
}

export function formatClock(seconds: number): string {
  if (seconds < 60) return String(seconds);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export function tableLabel(n: number | null | undefined): string {
  if (n === null || n === undefined) return "—";
  const t = tableInfo(n);
  return t ? `Mesa ${n} · ${t.name}` : `Mesa ${n}`;
}

export function TableFlag({ table, size = 40 }: { table: number; size?: number }) {
  const t = tableInfo(table);
  if (!t) return null;
  return <Flag kind={t.flag} color={colorHex(t.color)} size={size} />;
}

export function tableColor(table: number): string {
  const t = tableInfo(table);
  return t ? colorHex(t.color) : "#3b5b28";
}

/** Logo del patrocinador sin alterarlo: solo se escala dentro de su caja. */
export function SponsorLogo({
  mode,
  sponsor,
  className = "",
}: {
  mode?: WordMode;
  sponsor?: Sponsor;
  className?: string;
}) {
  const s = sponsor ?? SPONSORS[mode ?? "frente"];
  return (
    <div
      className={`flex items-center justify-center overflow-hidden ${className}`}
      style={{ background: s.background, aspectRatio: `${s.width} / ${s.height}` }}
    >
      {s.logo ? (
        <Image
          src={s.logo}
          alt={`Logo de ${s.name}`}
          width={s.width}
          height={s.height}
          unoptimized
          priority
          className="h-full w-full object-contain"
        />
      ) : (
        <span className="font-display font-extrabold text-white text-[2.4vw]">{s.name}</span>
      )}
    </div>
  );
}
