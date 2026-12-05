"use client";

import Image from "next/image";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Hangman } from "@/components/live/Hangman";
import {
  SponsorLogo,
  TableFlag,
  formatClock,
  tableColor,
  tableLabel,
  useCountdown,
} from "@/components/live/shared";
import { ranking } from "@/lib/live/engine";
import { PromoDR210 } from "@/components/live/PromoDR210";
import { PromoKontalid } from "@/components/live/PromoKontalid";
import { PromoVideo } from "@/components/live/PromoVideo";
import { playSfx, unlockSfx } from "@/components/live/sfx-player";
import { sfxFor, sfxForClock } from "@/lib/live/sfx-rules";
import { SPONSORS, VENUE, type Sponsor, type SponsorPromo } from "@/lib/live/sponsors";
import { MODE_LABELS, WORD_MODES, type ScreenPayload, type ScreenView, type WordMode } from "@/lib/live/types";
import { tableInfo } from "@/lib/teams-catalog";
import type { Mask } from "@/lib/word";

const POLL_MS = 1000;

/** Abre a pantalla completa la promoción de un patrocinador (al tocar su logo). */
const PromoContext = createContext<(promo: SponsorPromo) => void>(() => {});
const PLACE_LABEL = ["1.º", "2.º", "3.º", "4.º", "5.º"];
const PLACE_BG = ["#2B5932", "#C82A4B", "#1E5FA8", "#8A8A8A", "#8A8A8A"];

/** Proyector del evento: consulta el estado cada segundo y lo dibuja a pantalla completa. */
export function Screen() {
  const [payload, setPayload] = useState<ScreenPayload | null>(null);
  const [offset, setOffset] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const [isFull, setIsFull] = useState(false);
  const [promo, setPromo] = useState<SponsorPromo | null>(null);
  const [sound, setSound] = useState(false);
  const soundRef = useRef(false);
  const lastView = useRef<ScreenView | null>(null);
  const busy = useRef(false);

  const enableSound = useCallback(async (on: boolean) => {
    const ok = on ? await unlockSfx() : true;
    soundRef.current = on && ok;
    setSound(on && ok);
    if (on && ok) playSfx("pop", 0.6);
  }, []);

  useEffect(() => {
    if (!promo) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPromo(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [promo]);

  const poll = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    const sentAt = Date.now();
    try {
      const res = await fetch("/api/live/screen", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) {
        setProblem(json.message ?? "Sin conexión con el panel.");
        return;
      }
      const p = json as ScreenPayload;
      const fx = sfxFor(lastView.current, p.view);
      lastView.current = p.view;
      if (fx && soundRef.current) playSfx(fx);
      // Corrige el reloj del proyector con el del servidor (mitad del viaje de ida y vuelta).
      setOffset(p.serverNow - (sentAt + Date.now()) / 2);
      setPayload(p);
      setProblem(null);
    } catch {
      setProblem("Sin conexión. Reintentando…");
    } finally {
      busy.current = false;
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(poll, 0);
    const id = setInterval(poll, POLL_MS);
    const onFull = () => setIsFull(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFull);
    return () => {
      clearTimeout(first);
      clearInterval(id);
      document.removeEventListener("fullscreenchange", onFull);
    };
  }, [poll]);

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-[#FDF5EE] text-ink select-none">
      <PromoContext.Provider value={setPromo}>
        {payload ? <View view={payload.view} timer={payload} offset={offset} sound={sound} /> : <Waiting />}
      </PromoContext.Provider>
      {promo && (
        <div
          role="dialog"
          aria-label="Promoción del patrocinador (clic o Esc para cerrar)"
          onClick={() => setPromo(null)}
          className="absolute inset-0 z-20 flex cursor-pointer items-center justify-center bg-black"
        >
          {promo.kind === "image" ? (
            <Image src={promo.src} alt="Promoción del patrocinador" fill unoptimized priority className="object-contain" />
          ) : promo.kind === "dr210" ? (
            <PromoDR210 />
          ) : promo.kind === "video" ? (
            <PromoVideo
              video={promo.video}
              poster={promo.poster}
              posterWidth={promo.posterWidth}
              posterHeight={promo.posterHeight}
            />
          ) : promo.kind === "gallery" ? (
            <div className="flex h-full w-full items-center justify-center gap-[1.5vw] bg-[#111111] px-[2vw]">
              {promo.images.map((img) => (
                <Image
                  key={img.src}
                  src={img.src}
                  alt="Promoción del patrocinador"
                  width={img.width}
                  height={img.height}
                  unoptimized
                  priority
                  className="h-auto max-h-[88vh] w-auto min-w-0 rounded-[1vw] object-contain shadow-2xl"
                  style={{ maxWidth: `${Math.round((img.width / img.height) * 88 * 0.5625)}vw` }}
                />
              ))}
              <div className="flex shrink-0 flex-col items-center gap-[1.5vh] rounded-[1.4vw] bg-white p-[1.2vw]">
                <Image src={promo.qr} alt="Código QR de Instagram" width={660} height={660} unoptimized className="h-[30vh] w-[30vh]" />
                <p className="font-display text-[1.5vw] font-extrabold text-[#111]">{promo.qrLabel}</p>
                <p className="text-[1vw] font-bold uppercase tracking-wider text-[#555]">Síguenos en Instagram</p>
              </div>
            </div>
          ) : (
            <PromoKontalid code={promo.code} />
          )}
        </div>
      )}
      {problem && (
        <p className="absolute bottom-[1.5vh] left-1/2 -translate-x-1/2 rounded-full bg-danger/90 px-[1.5vw] py-[0.6vh] text-[1vw] font-bold text-white">
          {problem}
        </p>
      )}
      <button
        type="button"
        onClick={() => enableSound(!sound)}
        className={`absolute bottom-[1.5vh] left-[1.5vw] z-10 rounded-full px-4 py-2 text-xs font-bold transition ${
          sound
            ? "border border-line bg-white/80 text-ink opacity-40 hover:opacity-100"
            : "animate-pulse bg-cta text-white shadow-lg"
        }`}
      >
        {sound ? "🔊 Sonido activo" : "🔇 Toca para activar el sonido"}
      </button>
      {!isFull && (
        <button
          type="button"
          onClick={() => {
            if (!soundRef.current) void enableSound(true);
            document.documentElement.requestFullscreen?.().catch(() => {});
          }}
          className="absolute bottom-[1.5vh] right-[1.5vw] rounded-full border border-line bg-white/90 px-4 py-2 text-xs font-bold text-ink opacity-60 hover:opacity-100"
        >
          ⛶ Pantalla completa
        </button>
      )}
    </div>
  );
}

function View({ view, timer, offset, sound }: { view: ScreenView; timer: ScreenPayload; offset: number; sound: boolean }) {
  const seconds = useCountdown(timer.timer, offset);
  const lastSeconds = useRef<number | null>(null);
  useEffect(() => {
    const fx = sfxForClock(lastSeconds.current, seconds);
    lastSeconds.current = seconds;
    if (fx && sound) playSfx(fx, fx === "tick" ? 0.7 : 0.9);
  }, [seconds, sound]);
  switch (view.mode) {
    case "espera":
      return <Waiting />;
    case "tingo":
      return <Tingo />;
    case "frente":
      return (
        <GameFrame mode="frente">
          <Frente view={view} seconds={seconds} />
        </GameFrame>
      );
    case "ahorcadito":
      return (
        <GameFrame mode="ahorcadito">
          <Ahorcadito view={view} seconds={seconds} />
        </GameFrame>
      );
    case "duelo":
      return (
        <GameFrame mode="duelo">
          <Duelo view={view} seconds={seconds} />
        </GameFrame>
      );
  }
}

// ---------------------------------------------------------------------------
// Marco común: título del juego + patrocinador siempre visible
// ---------------------------------------------------------------------------

function GameFrame({ mode, children }: { mode: WordMode; children: React.ReactNode }) {
  return (
    <div className="flex h-full flex-col">
      <header className="flex h-[23vh] shrink-0 items-center justify-between gap-[2vw] border-b-[0.4vh] border-line bg-white px-[3vw]">
        <div className="flex items-center gap-[1.4vw]">
          <Image src="/logo.png" alt="11Diez" width={120} height={120} className="h-[10vh] w-auto" />
          <div>
            <p className="font-display text-[1.3vw] font-bold uppercase tracking-[0.2em] text-cta">
              La Liga de las Ardillas
            </p>
            <h1 className="font-display text-[3.6vw] font-extrabold leading-none text-primary-dark">
              {MODE_LABELS[mode]}
            </h1>
          </div>
        </div>
        <div className="flex items-center gap-[1.2vw]">
          <p className="text-right font-display text-[1.2vw] font-bold uppercase leading-tight tracking-wider text-muted">
            Presentado
            <br />
            por
          </p>
          <ClickableSponsor mode={mode} className="h-[20vh]">
            <SponsorLogo
              mode={mode}
              className="h-full rounded-[1.4vw] border-[0.3vh] border-line px-[0.8vw] py-[0.6vh] shadow-soft"
              key={mode}
            />
          </ClickableSponsor>
        </div>
      </header>
      <main className="min-h-0 flex-1 px-[3vw] py-[3vh]">{children}</main>
    </div>
  );
}

function SponsorWide({ mode, sponsor }: { mode?: WordMode; sponsor?: Sponsor }) {
  return (
    <ClickableSponsor mode={mode} sponsor={sponsor} className="h-full min-w-0 max-w-[17vw]">
      <SponsorLogo
        mode={mode}
        sponsor={sponsor}
        className="h-full max-w-full rounded-[1.6vw] border-[0.3vh] border-line p-[0.8vw] shadow-soft"
      />
    </ClickableSponsor>
  );
}

/** Si el patrocinador tiene promoción, su logo se vuelve un botón que la abre. */
function ClickableSponsor({
  mode,
  sponsor,
  className,
  children,
}: {
  mode?: WordMode;
  sponsor?: Sponsor;
  className: string;
  children: React.ReactNode;
}) {
  const open = useContext(PromoContext);
  const sp = sponsor ?? SPONSORS[mode ?? "frente"];
  const promo = sp.promo;
  if (!promo) return <div className={className}>{children}</div>;
  return (
    <button
      type="button"
      onClick={() => open(promo)}
      className={`${className} cursor-pointer transition hover:scale-[1.02]`}
      aria-label={`Ver promoción de ${sp.name}`}
    >
      {children}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Espera y Tingo
// ---------------------------------------------------------------------------

function Waiting() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-[4vh] px-[4vw]">
      <Image src="/mascot-waving.png" alt="Ardilla 11Diez" width={300} height={300} priority className="h-[28vh] w-auto" />
      <div className="text-center">
        <p className="font-display text-[1.8vw] font-bold uppercase tracking-[0.25em] text-cta">Lanzamiento 11Diez</p>
        <h1 className="font-display text-[6vw] font-extrabold leading-none text-primary-dark">La Liga de las Ardillas</h1>
      </div>
      <div className="flex flex-col items-center gap-[1.5vh]">
        <p className="font-display text-[1.2vw] font-bold uppercase tracking-[0.2em] text-muted">Patrocinadores</p>
        <div className="flex h-[16vh] max-w-[92vw] items-stretch justify-center gap-[1.2vw]">
          {WORD_MODES.map((m) => (
            <SponsorWide key={m} mode={m} />
          ))}
          <SponsorWide sponsor={VENUE} />
        </div>
      </div>
    </div>
  );
}

function Tingo() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-[5vh] px-[4vw]">
      <div className="text-center">
        <p className="font-display text-[1.8vw] font-bold uppercase tracking-[0.25em] text-cta">La Liga de las Ardillas</p>
        <h1 className="font-display text-[7vw] font-extrabold leading-none text-primary-dark">Tingo Tingo Tango</h1>
      </div>
      <p className="font-display text-[1.6vw] font-bold uppercase tracking-[0.2em] text-muted">Presentado por</p>
      <div className="h-[38vh]">
        <SponsorWide mode="tingo" />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Piezas
// ---------------------------------------------------------------------------

function Clock({ seconds, big = false }: { seconds: number | null; big?: boolean }) {
  if (seconds === null) return null;
  const urgent = seconds <= 5;
  return (
    <div
      className={`flex items-center justify-center rounded-full border-[0.8vh] px-[1.2vw] font-display font-extrabold tabular-nums ${
        big ? "h-[24vh] min-w-[24vh] text-[7vw]" : "h-[18vh] min-w-[18vh] text-[5vw]"
      } ${urgent ? "border-danger bg-danger/10 text-danger" : "border-primary bg-white text-primary-dark"}`}
      aria-label={`${seconds} segundos`}
    >
      {formatClock(seconds)}
    </div>
  );
}

function TableCard({
  table,
  active = false,
  dim = false,
  children,
  size = "lg",
}: {
  table: number | null;
  active?: boolean;
  dim?: boolean;
  children?: React.ReactNode;
  size?: "lg" | "md";
}) {
  if (table === null) {
    return (
      <div className="flex items-center justify-center rounded-[2vw] border-[0.4vh] border-dashed border-line p-[2vw] text-[1.6vw] text-muted">
        Pasa directo
      </div>
    );
  }
  const t = tableInfo(table);
  const color = tableColor(table);
  return (
    <div
      className={`flex flex-col items-center justify-center gap-[1vh] rounded-[2vw] border-[0.6vh] bg-white p-[1.5vw] text-center transition ${
        dim ? "opacity-40" : ""
      } ${active ? "scale-[1.03] shadow-[0_0_0_1vh_rgba(252,111,47,0.35)]" : "shadow-soft"}`}
      style={{ borderColor: color }}
    >
      <TableFlag table={table} size={size === "lg" ? 150 : 80} />
      <p className={`font-display font-extrabold leading-tight text-primary-dark ${size === "lg" ? "text-[2.8vw]" : "text-[1.6vw]"}`}>
        {t?.name ?? `Mesa ${table}`}
      </p>
      <p className={`font-bold uppercase tracking-wider text-muted ${size === "lg" ? "text-[1.4vw]" : "text-[1vw]"}`}>Mesa {table}</p>
      {children}
    </div>
  );
}

function Scoreboard({
  scores,
  title,
  unit,
  tables,
}: {
  scores: Record<string, number>;
  title: string;
  unit: string;
  tables: number[];
}) {
  const rows = ranking(scores, tables);
  return (
    <div className="flex h-full flex-col rounded-[1.6vw] border-[0.3vh] border-line bg-white p-[1.2vw] shadow-soft">
      <p className="mb-[1vh] font-display text-[1.3vw] font-extrabold uppercase tracking-wider text-primary">{title}</p>
      <ol className="flex flex-1 flex-col justify-between">
        {rows.map((r, i) => (
          <li key={r.table} className="flex items-center gap-[0.6vw] text-[1.25vw]">
            <span className="w-[2vw] text-right font-display font-extrabold text-muted">{i + 1}</span>
            <TableFlag table={r.table} size={34} />
            <span className="flex-1 truncate font-bold text-ink">{tableInfo(r.table)?.name}</span>
            <span className="font-display font-extrabold tabular-nums text-primary-dark">
              {r.points}
              <span className="ml-[0.3vw] text-[0.9vw] font-bold text-muted">{unit}</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Juego de la frente
// ---------------------------------------------------------------------------

function Frente({ view, seconds }: { view: Extract<ScreenView, { mode: "frente" }>; seconds: number | null }) {
  if (view.phase === "final") {
    return (
      <div className="flex h-full flex-col items-center gap-[3vh]">
        <div className="flex items-center gap-[3vw]">
          <h2 className="font-display text-[3.4vw] font-extrabold text-cta">¡Gran final!</h2>
          <Clock seconds={seconds} />
        </div>
        <div className="grid w-full flex-1 grid-cols-5 gap-[1.5vw]">
          {view.finalTables.map((table) => {
            const place = view.places.indexOf(table);
            return (
              <TableCard key={table} table={table} size="md" active={place >= 0}>
                {view.finalWords && (
                  <span className="rounded-[0.8vw] bg-primary-dark px-[1vw] py-[0.6vh] font-display text-[1.5vw] font-extrabold leading-tight text-[#FFF4E0]">
                    {view.finalWords[table]}
                  </span>
                )}
                {place >= 0 && (
                  <span
                    className="rounded-full px-[1.2vw] py-[0.6vh] font-display text-[2.4vw] font-extrabold text-white"
                    style={{ background: PLACE_BG[place] }}
                  >
                    {PLACE_LABEL[place]}
                  </span>
                )}
              </TableCard>
            );
          })}
        </div>
      </div>
    );
  }

  if (view.revealed && !view.current) {
    const { a, b, winner, word } = view.revealed;
    return (
      <div className="flex h-full flex-col items-center justify-center gap-[3vh]">
        <p className="font-display text-[2.2vw] font-extrabold uppercase tracking-[0.2em] text-muted">La palabra era</p>
        <div className="rounded-[2vw] border-[0.6vh] border-primary bg-white px-[4vw] py-[4vh] shadow-soft">
          <p className="text-center font-display text-[6.5vw] font-extrabold leading-none text-primary-dark">{word}</p>
        </div>
        <div className="flex items-center gap-[2vw]">
          <MiniTable table={a} win={winner === a} lose={winner !== a} />
          <span className="font-display text-[1.8vw] font-extrabold text-cta">vs</span>
          {b !== null && <MiniTable table={b} win={winner === b} lose={winner !== b} />}
        </div>
      </div>
    );
  }

  if (view.current) {
    const { a, b, turn, cluesA, cluesB } = view.current;
    return (
      <div className="flex h-full flex-col gap-[2vh]">
        <p className="text-center font-display text-[2vw] font-extrabold uppercase tracking-wider text-muted">
          Duelo {view.current.index + 1} de {view.duels.length}
        </p>
        <div className="grid flex-1 grid-cols-[1fr_auto_1fr] items-stretch gap-[3vw]">
          <TableCard table={a} active={turn === "a"} dim={turn === "b"}>
            <Clues n={cluesA} turn={turn === "a"} />
          </TableCard>
          <div className="flex flex-col items-center justify-center gap-[3vh]">
            <span className="font-display text-[5vw] font-extrabold text-cta">VS</span>
            <Clock seconds={seconds} big />
          </div>
          <TableCard table={b} active={turn === "b"} dim={turn === "a"}>
            <Clues n={cluesB} turn={turn === "b"} />
          </TableCard>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col gap-[2vh]">
      <p className="text-center font-display text-[2vw] font-extrabold uppercase tracking-wider text-muted">
        {view.duels.length ? "Duelos de la ronda" : "Sorteo de duelos en un momento…"}
      </p>
      <div className="grid flex-1 grid-cols-5 gap-[1.5vw]">
        {view.duels.map((d, i) => (
          <div key={i} className="flex flex-col justify-center gap-[1.5vh] rounded-[1.6vw] border-[0.3vh] border-line bg-white p-[1vw] shadow-soft">
            <p className="text-center font-display text-[1.2vw] font-extrabold uppercase text-muted">Duelo {i + 1}</p>
            <MiniTable table={d.a} win={d.winner === d.a} lose={d.winner !== null && d.winner !== d.a} />
            <p className="text-center font-display text-[1.4vw] font-extrabold text-cta">vs</p>
            {d.b === null ? (
              <p className="text-center text-[1.1vw] text-muted">Pasa directo</p>
            ) : (
              <MiniTable table={d.b} win={d.winner === d.b} lose={d.winner !== null && d.winner !== d.b} />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function Clues({ n, turn }: { n: number; turn: boolean }) {
  return (
    <p className={`rounded-full px-[1.2vw] py-[0.5vh] font-display text-[1.6vw] font-extrabold ${turn ? "bg-cta text-white" : "bg-warm text-muted"}`}>
      {turn ? "¡Su turno! · " : ""}Pistas {n}
    </p>
  );
}

function MiniTable({ table, win, lose }: { table: number; win: boolean; lose: boolean }) {
  return (
    <div className={`flex items-center gap-[0.6vw] rounded-[1vw] p-[0.5vw] ${win ? "bg-sage" : ""} ${lose ? "opacity-35" : ""}`}>
      <TableFlag table={table} size={48} />
      <span className="flex-1 font-display text-[1.25vw] font-extrabold leading-tight text-primary-dark">{tableInfo(table)?.name}</span>
      {win && <span className="text-[1.6vw]">✓</span>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Ahorcadito en vivo
// ---------------------------------------------------------------------------

function Ahorcadito({ view, seconds }: { view: Extract<ScreenView, { mode: "ahorcadito" }>; seconds: number | null }) {
  const over = view.status === "ganada" || view.status === "perdida";
  return (
    <div className="grid h-full grid-cols-[1fr_24vw] gap-[2vw]">
      <div className="flex min-w-0 flex-col gap-[2vh]">
        <div className="flex items-center justify-between">
          <p className="font-display text-[1.8vw] font-extrabold uppercase tracking-wider text-muted">
            {view.mask ? `Palabra ${view.wordNumber} de ${view.totalWords}` : "Preparando la primera palabra…"}
          </p>
          {view.hint && (
            <p className="rounded-full bg-sage px-[1.4vw] py-[0.6vh] font-display text-[1.6vw] font-bold text-primary">
              Pista: {view.hint}
            </p>
          )}
        </div>

        <div className="flex min-h-0 flex-1 items-center gap-[2vw]">
          <div className="flex h-full w-[16vw] shrink-0 flex-col items-center justify-center">
            <Hangman wrong={view.wrong} className="h-[34vh] w-auto" />
            <p className="font-display text-[1.4vw] font-extrabold text-danger">
              {view.wrong} de {view.maxWrong} fallos
            </p>
          </div>
          <div className="flex min-w-0 flex-1 flex-col items-center justify-center gap-[3vh]">
            {view.mask && <BigBoard mask={view.mask} />}
            {view.wrongLetters.length > 0 && (
              <div className="flex flex-wrap justify-center gap-[0.5vw]">
                {view.wrongLetters.map((l) => (
                  <span key={l} className="rounded-[0.6vw] bg-danger/10 px-[0.8vw] py-[0.3vh] font-display text-[1.8vw] font-extrabold text-danger line-through">
                    {l}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex h-[17vh] items-center gap-[2vw] rounded-[1.6vw] border-[0.3vh] border-line bg-white px-[2vw] shadow-soft">
          {over ? (
            <p className={`flex-1 font-display text-[2.6vw] font-extrabold ${view.status === "ganada" ? "text-primary" : "text-danger"}`}>
              {view.status === "ganada" ? `¡${tableLabel(view.solvedBy)} adivinó!` : "Nadie adivinó esta palabra"}
            </p>
          ) : view.turn !== null ? (
            <>
              <TableFlag table={view.turn} size={90} />
              <div className="flex-1">
                <p className="font-display text-[1.3vw] font-bold uppercase tracking-wider text-cta">Turno de</p>
                <p className="font-display text-[2.6vw] font-extrabold leading-none text-primary-dark">{tableLabel(view.turn)}</p>
                {view.lastEvent && <p className="mt-[0.6vh] text-[1.3vw] font-semibold text-muted">{view.lastEvent}</p>}
              </div>
              <Clock seconds={seconds} />
            </>
          ) : view.status === "jugando" ? (
            <div className="flex-1">
              {view.lastEvent && <p className="text-[1.4vw] font-semibold text-muted">{view.lastEvent}</p>}
              <p className="font-display text-[2.4vw] font-extrabold text-cta">¿Qué mesa sigue?</p>
            </div>
          ) : (
            <p className="flex-1 font-display text-[2vw] font-bold text-muted">{view.lastEvent ?? "En un momento empezamos"}</p>
          )}
        </div>
      </div>
      <Scoreboard scores={view.scores} title="Puntos por mesa" unit="pts" tables={view.tables} />
    </div>
  );
}

function BigBoard({ mask }: { mask: Mask }) {
  const longest = mask.reduce((m, row) => Math.max(m, row.length), 0);
  const cell = Math.min(5.2, 52 / Math.max(longest, 1));
  return (
    <div className="flex flex-col items-center gap-[1.6vh]">
      {mask.map((row, r) => (
        <div key={r} className="flex gap-[0.5vw]">
          {row.map((c, i) =>
            c.kind === "symbol" ? (
              <span key={i} className="font-display font-extrabold text-primary-dark" style={{ fontSize: `${cell * 0.8}vw` }}>
                {c.char}
              </span>
            ) : (
              <span
                key={i}
                className={`flex items-center justify-center rounded-[0.6vw] border-[0.4vh] font-display font-extrabold ${
                  c.char ? "border-primary bg-sage text-primary-dark" : "border-line bg-white text-transparent"
                }`}
                style={{ width: `${cell}vw`, height: `${cell * 1.25}vw`, fontSize: `${cell * 0.7}vw` }}
              >
                {c.char ?? "·"}
              </span>
            ),
          )}
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Duelo 1vs1
// ---------------------------------------------------------------------------

function Duelo({ view, seconds }: { view: Extract<ScreenView, { mode: "duelo" }>; seconds: number | null }) {
  return (
    <div className="grid h-full grid-cols-[1fr_24vw] gap-[2vw]">
      <div className="flex min-w-0 flex-col gap-[2vh]">
        <div className="flex items-center justify-between">
          <p className="font-display text-[1.8vw] font-extrabold uppercase tracking-wider text-muted">
            {view.round > 0 ? `Ronda ${view.round} de ${view.totalRounds}` : "Sorteo de la primera ronda en un momento…"}
          </p>
          {view.current?.isGold && (
            <p className="rounded-full bg-[#E2B12F] px-[1.4vw] py-[0.6vh] font-display text-[1.8vw] font-extrabold text-white">
              ★ Duelo de oro
            </p>
          )}
        </div>

        {view.current ? (
          <>
            <div className="grid grid-cols-[1fr_auto_1fr] items-stretch gap-[2vw]">
              <TableCard table={view.current.a} size="md" />
              <div className="flex flex-col items-center justify-center gap-[1vh]">
                <span className="font-display text-[3.6vw] font-extrabold text-cta">VS</span>
                <Clock seconds={seconds} />
              </div>
              <TableCard table={view.current.b} size="md" />
            </div>
            <div className="flex flex-1 items-center justify-center rounded-[1.6vw] border-[0.3vh] border-line bg-white p-[2vw] shadow-soft">
              <p className="text-center font-display text-[3vw] font-extrabold leading-tight text-primary-dark">
                {view.question ?? "Atentos al pulsador…"}
              </p>
            </div>
          </>
        ) : (
          <div className="grid flex-1 grid-cols-5 gap-[1.2vw]">
            {view.pairs.map((p, i) => (
              <div key={i} className="flex flex-col justify-center gap-[1.5vh] rounded-[1.6vw] border-[0.3vh] border-line bg-white p-[1vw] shadow-soft">
                <p className="text-center font-display text-[1.2vw] font-extrabold uppercase text-muted">Duelo {i + 1}</p>
                <MiniTable table={p.a} win={p.winner === p.a} lose={p.winner !== null && p.winner !== p.a} />
                <p className="text-center font-display text-[1.4vw] font-extrabold text-cta">vs</p>
                {p.b === null ? (
                  <p className="text-center text-[1.1vw] text-muted">Descansa</p>
                ) : (
                  <MiniTable table={p.b} win={p.winner === p.b} lose={p.winner !== null && p.winner !== p.b} />
                )}
              </div>
            ))}
          </div>
        )}
      </div>
      <Scoreboard scores={view.wins} title="Duelos ganados" unit="" tables={view.tables} />
    </div>
  );
}
