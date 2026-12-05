"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Keyboard } from "@/components/Keyboard";
import { TableFlag, formatClock, tableLabel, useCountdown } from "@/components/live/shared";
import {
  AH_MAX_WRONG,
  AH_TURN_SECONDS,
  DUELO_ANSWER_SECONDS,
  DUELO_ROUNDS,
  FRENTE_FINAL_SECONDS,
  FRENTE_TURN_SECONDS,
  FRENTE_MAX_CLUES,
  formatWordList,
  isGoldDuel,
  parseWordList,
  ranking,
} from "@/lib/live/engine";
import { SPONSORS } from "@/lib/live/sponsors";
import {
  LIVE_MODES,
  MODE_LABELS,
  WORD_MODES,
  type LiveAction,
  type LiveData,
  type WordItem,
  type WordMode,
} from "@/lib/live/types";
import { TABLES } from "@/lib/teams-catalog";
import { buildMask, classifyGuesses } from "@/lib/word";

const POLL_MS = 2000;
const btn =
  "rounded-xl border border-line bg-white px-3 py-2 text-xs font-bold text-ink hover:bg-warm disabled:opacity-40 disabled:cursor-not-allowed";
const primary =
  "rounded-xl bg-primary px-3 py-2 text-xs font-bold text-white hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed";
const cta =
  "rounded-xl bg-cta px-3 py-2 text-sm font-extrabold text-white hover:brightness-95 disabled:opacity-40 disabled:cursor-not-allowed";
const danger =
  "rounded-xl bg-danger px-3 py-2 text-xs font-bold text-white hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed";
const card = "rounded-3xl border border-line bg-white p-4 shadow-soft";

type Act = (action: LiveAction, confirmText?: string) => Promise<boolean>;

export function EventoClient({ initial, initialError }: { initial: LiveData | null; initialError: string | null }) {
  const router = useRouter();
  const [data, setData] = useState<LiveData | null>(initial);
  const [offset, setOffset] = useState(0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(
    initialError ? { ok: false, text: initialError } : null,
  );
  const [tab, setTab] = useState<WordMode>("frente");
  const inFlight = useRef(false);

  const accept = useCallback((json: { data: LiveData; serverNow: number }, sentAt: number) => {
    setData(json.data);
    setOffset(json.serverNow - (sentAt + Date.now()) / 2);
  }, []);

  const poll = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    const sentAt = Date.now();
    try {
      const res = await fetch("/api/admin/live", { cache: "no-store" });
      const json = await res.json();
      if (res.status === 401) router.push("/admin/login");
      else if (res.ok) accept(json, sentAt);
    } catch {
      /* el siguiente intento lo resuelve */
    } finally {
      inFlight.current = false;
    }
  }, [accept, router]);

  useEffect(() => {
    const id = setInterval(poll, POLL_MS);
    return () => clearInterval(id);
  }, [poll]);

  const act: Act = useCallback(
    async (action, confirmText) => {
      if (confirmText && !window.confirm(confirmText)) return false;
      setBusy(true);
      inFlight.current = true;
      setMsg(null);
      const sentAt = Date.now();
      try {
        const res = await fetch("/api/admin/live", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(action),
        });
        const json = await res.json();
        if (!res.ok) {
          if (res.status === 401) router.push("/admin/login");
          setMsg({ ok: false, text: json.message ?? "No se pudo completar." });
          return false;
        }
        accept(json, sentAt);
        return true;
      } catch {
        setMsg({ ok: false, text: "Error de conexión. Intenta de nuevo." });
        return false;
      } finally {
        inFlight.current = false;
        setBusy(false);
      }
    },
    [accept, router],
  );

  const seconds = useCountdown(data?.timer ?? { endsAt: null, seconds: 0 }, offset);

  if (!data) {
    return (
      <div className={`${card} space-y-2`}>
        <h1 className="font-display text-2xl font-extrabold text-primary-dark">Evento en vivo</h1>
        <p className="rounded-2xl bg-danger/10 px-4 py-3 text-sm font-bold text-danger">
          {initialError ?? "No se pudo cargar el evento."}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Barra de control: qué se ve en pantalla, cronómetro y deshacer */}
      <div className={`${card} space-y-3`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-extrabold text-primary-dark">Evento en vivo</h1>
            <p className="text-sm text-muted">
              En pantalla ahora: <b className="text-primary">{MODE_LABELS[data.screen]}</b>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div
              className={`flex min-w-[88px] items-center justify-center rounded-2xl border px-3 py-1.5 font-display text-xl font-extrabold tabular-nums ${
                seconds !== null && seconds <= 5 ? "border-danger text-danger" : "border-line text-primary-dark"
              }`}
              aria-label="Cronómetro"
            >
              {seconds === null ? "—" : formatClock(seconds)}
            </div>
            <button className={btn} disabled={busy || seconds === null} onClick={() => act({ type: "timer-stop" })}>
              ⏹ Parar tiempo
            </button>
            <button className={btn} disabled={busy || data.undo.length === 0} onClick={() => act({ type: "undo" })}>
              ↶ Deshacer
            </button>
            <button
              className={danger}
              disabled={busy}
              onClick={() =>
                act(
                  { type: "reset-all" },
                  "¿Reiniciar TODO el evento? Se borran duelos, rondas y puntajes de los 4 juegos y la pantalla vuelve a espera. Las listas de palabras se conservan, todas sin usar. Si te equivocas, lo devuelves con Deshacer.",
                )
              }
            >
              Reiniciar todo
            </button>
            <a className={primary} href="/pantalla" target="_blank" rel="noopener">
              Abrir pantalla ↗
            </a>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {LIVE_MODES.map((m) => (
            <button
              key={m}
              disabled={busy}
              onClick={() => act({ type: "screen", mode: m })}
              className={`rounded-xl px-3 py-2 text-xs font-bold transition ${
                data.screen === m ? "bg-cta text-white" : "border border-line bg-warm text-ink hover:bg-sage"
              }`}
            >
              {data.screen === m ? "● " : "Mostrar: "}
              {MODE_LABELS[m]}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1.5 border-t border-line pt-3">
          <span className="mr-1 text-xs font-bold uppercase tracking-wider text-muted">Mesas que juegan:</span>
          {TABLES.map((t) => {
            const on = data.tables.includes(t.number);
            return (
              <button
                key={t.number}
                disabled={busy}
                onClick={() =>
                  act(
                    { type: "tables", tables: on ? data.tables.filter((n) => n !== t.number) : [...data.tables, t.number] },
                    on ? `¿Sacar la mesa ${t.number} (${t.name}) de los juegos de esta noche?` : undefined,
                  )
                }
                title={t.name}
                className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                  on ? "bg-primary text-white" : "border border-dashed border-line bg-white text-muted line-through"
                }`}
              >
                {t.number}
              </button>
            );
          })}
        </div>
        {msg && (
          <p
            role={msg.ok ? "status" : "alert"}
            className={`rounded-2xl px-4 py-2 text-sm font-bold ${msg.ok ? "bg-sage text-primary" : "bg-danger/10 text-danger"}`}
          >
            {msg.text}
          </p>
        )}
      </div>

      {/* Pestañas de cada juego (no cambian la pantalla) */}
      <div className="flex flex-wrap gap-2" role="tablist">
        {WORD_MODES.map((m) => (
          <button
            key={m}
            role="tab"
            aria-selected={tab === m}
            onClick={() => setTab(m)}
            className={`rounded-2xl px-4 py-2.5 text-left transition ${
              tab === m ? "bg-primary text-white" : "border border-line bg-white text-ink hover:bg-warm"
            }`}
          >
            <span className="block font-display text-sm font-extrabold">{MODE_LABELS[m]}</span>
            <span className={`block text-[11px] ${tab === m ? "text-white/80" : "text-muted"}`}>
              {SPONSORS[m].name}
              {data.screen === m ? " · en pantalla" : ""}
            </span>
          </button>
        ))}
      </div>

      {data.screen !== tab && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-cta/40 bg-warm px-4 py-2 text-sm">
          <span>
            Este juego <b>no está en pantalla</b>. Puedes prepararlo sin que el público lo vea.
          </span>
          <button className={cta} disabled={busy} onClick={() => act({ type: "screen", mode: tab })}>
            Mostrar en pantalla
          </button>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <div className="min-w-0 space-y-4">
          {tab === "frente" && <FrentePanel data={data} act={act} busy={busy} />}
          {tab === "ahorcadito" && <AhorcaditoPanel data={data} act={act} busy={busy} />}
          {tab === "duelo" && <DueloPanel data={data} act={act} busy={busy} />}
          {tab === "tingo" && <TingoPanel data={data} act={act} busy={busy} />}
          <button
            className={danger}
            disabled={busy}
            onClick={() =>
              act(
                { type: "reset", mode: tab },
                `¿Reiniciar ${MODE_LABELS[tab]}? Se borran sus resultados y todas sus palabras quedan sin usar.`,
              )
            }
          >
            Reiniciar {MODE_LABELS[tab]}
          </button>
        </div>
        <WordList key={tab} mode={tab} words={data.words[tab]} act={act} busy={busy} />
      </div>
    </div>
  );
}

interface PanelProps {
  data: LiveData;
  act: Act;
  busy: boolean;
}

function wordText(words: WordItem[], id: string | null): string {
  if (!id) return "—";
  return words.find((w) => w.id === id)?.text ?? "(ya no está en la lista)";
}

function Secret({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border-2 border-dashed border-cta/60 bg-warm px-4 py-3">
      <p className="text-[11px] font-bold uppercase tracking-wider text-cta">{label} · solo en tu panel</p>
      <div className="font-display text-2xl font-extrabold text-primary-dark">{children}</div>
    </div>
  );
}

function TableName({ table }: { table: number | null }) {
  if (table === null) return <span className="text-muted">Pasa directo</span>;
  return (
    <span className="inline-flex items-center gap-1.5">
      <TableFlag table={table} size={26} />
      <span className="font-bold">{tableLabel(table)}</span>
    </span>
  );
}

/** Cambia a mano la mesa de un lado del duelo (si ya estaba en otro duelo, se intercambian). */
function SlotPicker({
  value,
  disabled,
  onPick,
  tables,
}: {
  value: number | null;
  disabled: boolean;
  onPick: (table: number) => void;
  tables: number[];
}) {
  return (
    <span className="inline-flex items-center gap-1.5">
      {value !== null && <TableFlag table={value} size={26} />}
      <select
        value={value ?? ""}
        disabled={disabled}
        onChange={(e) => onPick(Number(e.target.value))}
        className="rounded-lg border border-line bg-white px-2 py-1 text-sm font-bold text-ink"
        aria-label="Cambiar mesa"
      >
        {value === null && <option value="">Pasa directo</option>}
        {TABLES.filter((t) => tables.includes(t.number) || t.number === value).map((t) => (
          <option key={t.number} value={t.number}>
            Mesa {t.number} · {t.name}
          </option>
        ))}
      </select>
    </span>
  );
}

// ---------------------------------------------------------------------------
// Juego de la frente
// ---------------------------------------------------------------------------

function FrentePanel({ data, act, busy }: PanelProps) {
  const f = data.frente;
  const words = data.words.frente;
  const cur = f.current === null ? null : f.duels[f.current];
  const pending = f.duels.filter((d) => d.winner === null).length;

  if (f.phase === "final") {
    return (
      <div className={`${card} space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-extrabold text-primary-dark">Gran final</h2>
          <div className="flex flex-wrap gap-2">
            <button className={cta} disabled={busy} onClick={() => act({ type: "timer", seconds: FRENTE_FINAL_SECONDS })}>
              ▶ Iniciar 5 min
            </button>
            <button
              className={f.finalRevealed ? cta : primary}
              disabled={busy}
              onClick={() => act({ type: "frente-reveal-final", show: !f.finalRevealed })}
            >
              {f.finalRevealed ? "🙈 Ocultar palabras" : "👁 Mostrar palabras en pantalla"}
            </button>
            <button className={btn} disabled={busy} onClick={() => act({ type: "frente-duelos" })}>
              ← Volver a los duelos
            </button>
          </div>
        </div>
        <p className="text-sm text-muted">Toca la mesa en el orden en que adivina. Las 3 primeras son 1.ª, 2.ª y 3.ª.</p>
        <div className="space-y-2">
          {f.final.entries.map((e) => {
            const place = f.final.places.indexOf(e.table);
            return (
              <div key={e.table} className="flex flex-wrap items-center gap-3 rounded-2xl border border-line p-3">
                <div className="min-w-[200px] flex-1">
                  <TableName table={e.table} />
                  <p className="mt-1 text-sm">
                    Palabra: <b className="font-display text-lg text-primary-dark">{wordText(words, e.wordId)}</b>
                  </p>
                </div>
                <button className={btn} disabled={busy} onClick={() => act({ type: "frente-word", table: e.table })}>
                  Cambiar palabra
                </button>
                {place >= 0 ? (
                  <span className="rounded-xl bg-sage px-3 py-2 text-sm font-extrabold text-primary">{place + 1}.º</span>
                ) : (
                  <button className={primary} disabled={busy} onClick={() => act({ type: "frente-place", table: e.table })}>
                    ✓ Adivinó
                  </button>
                )}
              </div>
            );
          })}
        </div>
        <button className={btn} disabled={busy || f.final.places.length === 0} onClick={() => act({ type: "frente-unplace" })}>
          Quitar el último puesto
        </button>
      </div>
    );
  }

  return (
    <>
      {cur && f.current !== null ? (
        <div className={`${card} space-y-4`}>
          <h2 className="font-display text-lg font-extrabold text-primary-dark">
            Duelo {f.current + 1} en juego
          </h2>
          <Secret label="Palabra de la frente">{wordText(words, cur.wordId)}</Secret>
          <div className="grid gap-3 sm:grid-cols-2">
            {(["a", "b"] as const).map((side) => {
              const table = side === "a" ? cur.a : cur.b;
              const clues = side === "a" ? cur.cluesA : cur.cluesB;
              if (table === null) return null;
              return (
                <div
                  key={side}
                  className={`space-y-2 rounded-2xl border-2 p-3 ${cur.turn === side ? "border-cta bg-warm" : "border-line"}`}
                >
                  <TableName table={table} />
                  <p className={`text-sm ${clues >= FRENTE_MAX_CLUES ? "font-bold text-danger" : "text-muted"}`}>
                    Pistas: {clues} de {FRENTE_MAX_CLUES}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      className={btn}
                      disabled={busy || cur.turn === side}
                      onClick={() => act({ type: "frente-turn", side })}
                    >
                      {cur.turn === side ? "Tiene el turno" : "Darle el turno"}
                    </button>
                    <button
                      className={primary}
                      disabled={busy}
                      onClick={() => act({ type: "frente-win", table }, `¿${tableLabel(table)} gana el duelo?`)}
                    >
                      ✓ Ganó
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-bg p-3">
            <button
              className={cta}
              disabled={busy || cur.turn === null}
              onClick={() => act({ type: "timer", seconds: FRENTE_TURN_SECONDS })}
            >
              ▶ Iniciar {FRENTE_TURN_SECONDS} s
            </button>
            <button className={danger} disabled={busy || cur.turn === null || cur.b === null} onClick={() => act({ type: "frente-miss" })}>
              ✗ Se equivocó · pasa a Mesa {cur.turn === "a" ? cur.b : cur.a}
            </button>
            <span className="text-xs text-muted">
              {cur.turn === null ? "Dale el turno a la mesa que empieza (cara o sello)." : "El tiempo solo corre cuando lo inicias."}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button className={btn} disabled={busy} onClick={() => act({ type: "frente-word" })}>
              Cambiar palabra
            </button>
            <button className={btn} disabled={busy} onClick={() => act({ type: "frente-cancel" })}>
              ✕ Cancelar duelo (volver a la lista)
            </button>
            {cur.cluesA >= FRENTE_MAX_CLUES && cur.cluesB >= FRENTE_MAX_CLUES && (
              <span className="text-xs font-bold text-danger">Nadie adivinó en 5 pistas: cambia la palabra.</span>
            )}
          </div>
        </div>
      ) : null}

      <div className={`${card} space-y-3`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-extrabold text-primary-dark">Duelos de 2 mesas</h2>
          <button
            className={btn}
            disabled={busy}
            onClick={() =>
              act(
                { type: "frente-sortear" },
                f.duels.length ? "¿Sortear de nuevo? Se borran los duelos y ganadores actuales." : undefined,
              )
            }
          >
            🎲 {f.duels.length ? "Sortear de nuevo" : "Sortear duelos"}
          </button>
        </div>
        {f.duels.length === 0 ? (
          <p className="text-sm text-muted">Sortea para armar los 5 duelos.</p>
        ) : (
          <p className="text-xs text-muted">Puedes cambiar las mesas de cualquier duelo que no haya empezado: si escoges una que está en otro duelo, se intercambian.</p>
        )}
        <ol className="space-y-2">
          {f.duels.map((d, i) => (
            <li
              key={i}
              className={`flex flex-wrap items-center gap-3 rounded-2xl border p-3 ${f.current === i ? "border-cta bg-warm" : "border-line"}`}
            >
              <span className="w-16 font-display text-xs font-extrabold uppercase text-muted">Duelo {i + 1}</span>
              <span className="flex flex-1 flex-wrap items-center gap-2 text-sm">
                {d.winner === null && f.current !== i ? (
                  <>
                    <SlotPicker tables={data.tables} value={d.a} disabled={busy} onPick={(table) => act({ type: "frente-slot", index: i, side: "a", table })} />
                    <b className="text-cta">vs</b>
                    <SlotPicker tables={data.tables} value={d.b} disabled={busy} onPick={(table) => act({ type: "frente-slot", index: i, side: "b", table })} />
                  </>
                ) : (
                  <>
                    <TableName table={d.a} /> <b className="text-cta">vs</b> <TableName table={d.b} />
                  </>
                )}
              </span>
              {d.winner !== null ? (
                <span className="flex items-center gap-2">
                  <span className="rounded-xl bg-sage px-3 py-1.5 text-xs font-bold text-primary">Ganó Mesa {d.winner}</span>
                  {d.b !== null && d.wordId && (
                    <button
                      className={f.revealed === i ? cta : primary}
                      disabled={busy || f.current !== null}
                      onClick={() => act({ type: "frente-reveal", index: f.revealed === i ? null : i })}
                      title={wordText(words, d.wordId)}
                    >
                      {f.revealed === i ? "🙈 Ocultar palabra" : "👁 Mostrar palabra en pantalla"}
                    </button>
                  )}
                  {d.b !== null && (
                    <button className={btn} disabled={busy} onClick={() => act({ type: "frente-unwin", index: i })}>
                      Quitar ganador
                    </button>
                  )}
                </span>
              ) : f.current === i ? (
                <span className="text-xs font-bold text-cta">En juego</span>
              ) : (
                <button className={primary} disabled={busy || f.current !== null} onClick={() => act({ type: "frente-start", index: i })}>
                  Jugar
                </button>
              )}
            </li>
          ))}
        </ol>
        {f.duels.length > 0 && (
          <button
            className={cta}
            disabled={busy || pending > 0}
            onClick={() => act({ type: "frente-final" }, "¿Pasar a la final con las 5 mesas ganadoras?")}
          >
            {pending > 0 ? `Faltan ${pending} duelos para la final` : "Pasar a la final →"}
          </button>
        )}
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Ahorcadito en vivo
// ---------------------------------------------------------------------------

function AhorcaditoPanel({ data, act, busy }: PanelProps) {
  const ah = data.ahorcadito;
  const words = data.words.ahorcadito;
  const word = ah.current === null ? null : words[ah.current];
  const playing = ah.status === "jugando";
  const { correct, wrong } = word ? classifyGuesses(word.text, ah.guessed) : { correct: [], wrong: [] };
  const mask = word ? buildMask(word.text, ah.guessed) : null;
  const remaining = words.filter((w) => !w.used).length;
  const [pick, setPick] = useState<string>("");
  const pickIndex = pick === "" ? -1 : words.findIndex((w) => w.id === pick);

  return (
    <>
      <div className={`${card} space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-extrabold text-primary-dark">
            {word ? `Palabra ${ah.played.length} de ${words.length}` : "Ahorcadito en vivo"}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={pick}
              onChange={(e) => setPick(e.target.value)}
              disabled={busy || playing}
              className="max-w-[260px] rounded-xl border border-line bg-white px-3 py-2 text-sm font-bold text-ink"
              aria-label="Escoger la palabra que sigue"
            >
              <option value="">La siguiente de la lista</option>
              {words.map((w, i) => (
                <option key={w.id} value={w.id}>
                  {i + 1}. {w.text}
                  {w.used ? " (ya jugada)" : ""}
                </option>
              ))}
            </select>
            <button
              className={cta}
              disabled={busy || playing || (pickIndex < 0 && remaining === 0)}
              onClick={async () => {
                const ok = await act(pickIndex >= 0 ? { type: "ah-start", index: pickIndex } : { type: "ah-start" });
                if (ok) setPick("");
              }}
            >
              {word ? "Jugar palabra →" : "▶ Empezar"}
            </button>
          </div>
        </div>

        {word ? (
          <>
            <Secret label="Palabra">
              {word.text}
              {word.extra && <span className="ml-2 text-sm font-bold text-muted">Pista: {word.extra}</span>}
            </Secret>
            <p className="font-display text-xl font-extrabold tracking-[0.2em] text-primary-dark">
              {mask?.map((row) => row.map((c) => c.char ?? "_").join(" ")).join("   ")}
            </p>
            <p className="text-sm">
              Fallos: <b className="text-danger">{ah.wrong} de {AH_MAX_WRONG}</b>
              {ah.lastEvent && <span className="ml-3 text-muted">· {ah.lastEvent}</span>}
            </p>

            {playing ? (
              <div className="space-y-3 rounded-2xl border-2 border-cta bg-warm p-3">
                <div>
                  <p className="mb-1.5 text-xs font-bold uppercase tracking-wider text-cta">
                    {ah.turn === null ? "¿Qué mesa sigue? Tócala" : "Mesa con el turno (tócala otra para cambiar)"}
                  </p>
                  <div className="grid grid-cols-5 gap-1.5">
                    {TABLES.filter((t) => data.tables.includes(t.number)).map((t) => {
                      const active = ah.turn === t.number;
                      const suggested = ah.turn === null && ah.nextStarter === t.number && ah.played.length > 0;
                      return (
                        <button
                          key={t.number}
                          disabled={busy || active}
                          onClick={() => act({ type: "ah-turn", table: t.number })}
                          className={`flex items-center gap-1.5 rounded-xl border-2 px-2 py-1.5 text-left text-xs font-bold transition ${
                            active
                              ? "border-cta bg-cta text-white"
                              : suggested
                                ? "border-dashed border-cta bg-white text-ink"
                                : "border-line bg-white text-ink hover:border-cta"
                          }`}
                          title={suggested ? "Sigue en orden" : undefined}
                        >
                          <TableFlag table={t.number} size={20} />
                          <span className="min-w-0 truncate">
                            {t.number}. {t.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {ah.turn !== null ? (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm">
                        Turno de <TableName table={ah.turn} />
                      </p>
                      <button className={cta} disabled={busy} onClick={() => act({ type: "timer", seconds: AH_TURN_SECONDS })}>
                        ▶ Iniciar {AH_TURN_SECONDS} s
                      </button>
                    </div>
                    <p className="text-xs font-bold text-muted">
                      El tiempo solo corre cuando lo inicias. Si la letra está, la misma mesa sigue; si no está, el turno queda
                      libre y escoges qué mesa sigue.
                    </p>
                    <Keyboard
                      correctLetters={correct}
                      wrongLetters={wrong}
                      disabled={busy}
                      onSelect={(letter) => act({ type: "ah-letter", letter })}
                    />
                    <div className="flex flex-wrap gap-2">
                      <button className={primary} disabled={busy} onClick={() => act({ type: "ah-guess", correct: true })}>
                        Arriesgó y acertó (+5)
                      </button>
                      <button className={danger} disabled={busy} onClick={() => act({ type: "ah-guess", correct: false })}>
                        Arriesgó y falló
                      </button>
                      <button className={btn} disabled={busy} onClick={() => act({ type: "ah-pass" })}>
                        Se acabó el tiempo (sin fallo)
                      </button>
                    </div>
                  </>
                ) : (
                  <p className="text-sm font-bold text-ink">
                    {ah.played.length > 0 && ah.lastEvent ? `${ah.lastEvent}. ` : ""}Escoge arriba la mesa que juega.
                  </p>
                )}
              </div>
            ) : (
              <p className={`rounded-2xl px-4 py-3 text-sm font-bold ${ah.status === "ganada" ? "bg-sage text-primary" : "bg-danger/10 text-danger"}`}>
                {ah.status === "ganada" ? `Ganó ${tableLabel(ah.solvedBy)}.` : "Nadie ganó esta palabra."} En la siguiente palabra
                escoges qué mesa empieza.
              </p>
            )}
          </>
        ) : (
          <p className="text-sm text-muted">
            Carga las palabras a la derecha. Tú escoges qué mesa juega; si acierta la letra sigue la misma, si falla escoges
            la siguiente. 10 s por turno (los inicias tú). Letra que está: +1. Palabra correcta: +5.
          </p>
        )}
        {remaining === 0 && words.length > 0 && !playing && (
          <p className="text-sm font-bold text-primary">Ya se jugaron todas las palabras.</p>
        )}
      </div>

      <ScoreTable
        tables={data.tables}
        title="Puntos por mesa"
        scores={ah.scores}
        busy={busy}
        onAdjust={(table, delta) => act({ type: "ah-score", table, delta })}
      />
    </>
  );
}

// ---------------------------------------------------------------------------
// Duelo 1vs1
// ---------------------------------------------------------------------------

function DueloPanel({ data, act, busy }: PanelProps) {
  const d = data.duelo;
  const words = data.words.duelo;
  const pair = d.current === null ? null : d.pairs[d.current];
  const q = d.questionId ? words.find((w) => w.id === d.questionId) : null;
  const roundDone = d.pairs.length > 0 && d.pairs.every((p) => p.winner !== null || p.b === null);

  return (
    <>
      {pair && d.current !== null && (
        <div className={`${card} space-y-4`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg font-extrabold text-primary-dark">Duelo {d.current + 1} en juego</h2>
            {isGoldDuel(d, d.current) && (
              <span className="rounded-full bg-[#E2B12F] px-3 py-1 text-xs font-extrabold text-white">★ Duelo de oro · bono de libro</span>
            )}
          </div>
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <TableName table={pair.a} /> <b className="text-cta">vs</b> <TableName table={pair.b} />
          </p>
          {q ? (
            <>
              <div className="rounded-2xl border border-line bg-warm px-4 py-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted">Pregunta · en pantalla</p>
                <p className="font-display text-lg font-extrabold text-ink">{q.text}</p>
              </div>
              <Secret label="Respuesta">{q.extra}</Secret>
            </>
          ) : (
            <p className="text-sm text-muted">Muestra la pregunta cuando los dos estén en el pulsador.</p>
          )}
          <div className="flex flex-wrap gap-2">
            <button className={cta} disabled={busy} onClick={() => act({ type: "duelo-question" })}>
              {q ? "Nadie acertó: otra pregunta" : "Mostrar pregunta"}
            </button>
            <button className={btn} disabled={busy || !q} onClick={() => act({ type: "timer", seconds: DUELO_ANSWER_SECONDS })}>
              ▶ Iniciar 5 s para responder
            </button>
            <button className={btn} disabled={busy} onClick={() => act({ type: "duelo-cancel" })}>
              ✕ Cancelar duelo (volver a la lista)
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {[pair.a, pair.b].map((t) =>
              t === null ? null : (
                <button
                  key={t}
                  className={primary}
                  disabled={busy}
                  onClick={() => act({ type: "duelo-win", table: t }, `¿${tableLabel(t)} gana el duelo?`)}
                >
                  ✓ Ganó Mesa {t}
                </button>
              ),
            )}
          </div>
        </div>
      )}

      <div className={`${card} space-y-3`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-extrabold text-primary-dark">
            {d.round > 0 ? `Ronda ${d.round} de ${DUELO_ROUNDS}` : "Rondas"}
          </h2>
          <button
            className={btn}
            disabled={busy || d.current !== null}
            onClick={() =>
              act(
                { type: "duelo-sortear" },
                d.round > 0 && !roundDone ? "La ronda actual no ha terminado. ¿Sortear la siguiente de todas formas?" : undefined,
              )
            }
          >
            🎲 Sortear ronda {d.round + 1}
          </button>
          {d.round > 0 && (
            <button
              className={btn}
              disabled={busy || d.current !== null}
              onClick={() =>
                act(
                  { type: "duelo-resortear" },
                  `¿Sortear de nuevo la ronda ${d.round}? Se borran sus ganadores y se les descuentan los duelos.`,
                )
              }
            >
              🎲 Sortear de nuevo la ronda {d.round}
            </button>
          )}
        </div>
        {d.pairs.length === 0 && <p className="text-sm text-muted">Sortea la ronda 1 para armar los 5 duelos.</p>}
        <ol className="space-y-2">
          {d.pairs.map((p, i) => (
            <li
              key={i}
              className={`flex flex-wrap items-center gap-3 rounded-2xl border p-3 ${d.current === i ? "border-cta bg-warm" : "border-line"}`}
            >
              <span className="w-16 font-display text-xs font-extrabold uppercase text-muted">Duelo {i + 1}</span>
              <span className="flex flex-1 flex-wrap items-center gap-2 text-sm">
                {p.winner === null && d.current !== i ? (
                  <>
                    <SlotPicker tables={data.tables} value={p.a} disabled={busy} onPick={(table) => act({ type: "duelo-slot", index: i, side: "a", table })} />
                    <b className="text-cta">vs</b>
                    <SlotPicker tables={data.tables} value={p.b} disabled={busy} onPick={(table) => act({ type: "duelo-slot", index: i, side: "b", table })} />
                  </>
                ) : (
                  <>
                    <TableName table={p.a} /> <b className="text-cta">vs</b> <TableName table={p.b} />
                  </>
                )}
              </span>
              {p.winner !== null ? (
                <span className="flex items-center gap-2">
                  <span className="rounded-xl bg-sage px-3 py-1.5 text-xs font-bold text-primary">Ganó Mesa {p.winner}</span>
                  <button className={btn} disabled={busy} onClick={() => act({ type: "duelo-unwin", index: i })}>
                    Quitar ganador
                  </button>
                </span>
              ) : d.current === i ? (
                <span className="text-xs font-bold text-cta">En juego</span>
              ) : p.b !== null ? (
                <button className={primary} disabled={busy || d.current !== null} onClick={() => act({ type: "duelo-start", index: i })}>
                  Jugar
                </button>
              ) : null}
            </li>
          ))}
        </ol>
      </div>

      <ScoreTable
        tables={data.tables}
        title="Duelos ganados"
        scores={d.wins}
        busy={busy}
        onAdjust={(table, delta) => act({ type: "duelo-score", table, delta })}
      />
    </>
  );
}

// ---------------------------------------------------------------------------
// Tingo Tingo Tango (solo panel)
// ---------------------------------------------------------------------------

function TingoPanel({ data, act, busy }: PanelProps) {
  const words = data.words.tingo;
  return (
    <div className={`${card} space-y-4`}>
      <h2 className="font-display text-lg font-extrabold text-primary-dark">Tingo Tingo Tango</h2>
      <p className="text-sm text-muted">
        El juego no se transmite. En pantalla solo sale el título con el logo de {SPONSORS.tingo.name}. Aquí sacas la palabra con
        la que arranca James.
      </p>
      {data.tingo.wordId && <Secret label="Palabra para James">{wordText(words, data.tingo.wordId)}</Secret>}
      <button className={cta} disabled={busy} onClick={() => act({ type: "tingo-word" })}>
        {data.tingo.wordId ? "Sacar otra palabra" : "Sacar palabra"}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Piezas compartidas
// ---------------------------------------------------------------------------

function ScoreTable({
  title,
  tables,
  scores,
  busy,
  onAdjust,
}: {
  title: string;
  tables: number[];
  scores: Record<string, number>;
  busy: boolean;
  onAdjust: (table: number, delta: number) => void;
}) {
  const rows = ranking(scores, tables);
  return (
    <div className={`${card} space-y-2`}>
      <h2 className="font-display text-lg font-extrabold text-primary-dark">{title}</h2>
      <p className="text-xs text-muted">Los botones − y + son para corregir a mano.</p>
      <ol className="divide-y divide-line">
        {rows.map((r, i) => (
          <li key={r.table} className="flex items-center gap-3 py-1.5 text-sm">
            <span className="w-5 text-right font-display font-extrabold text-muted">{i + 1}</span>
            <span className="flex-1">
              <TableName table={r.table} />
            </span>
            <button className={btn} disabled={busy} onClick={() => onAdjust(r.table, -1)} aria-label={`Restar 1 a mesa ${r.table}`}>
              −
            </button>
            <span className="w-8 text-center font-display text-lg font-extrabold tabular-nums">{r.points}</span>
            <button className={btn} disabled={busy} onClick={() => onAdjust(r.table, 1)} aria-label={`Sumar 1 a mesa ${r.table}`}>
              +
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

const LIST_HELP: Record<WordMode, { title: string; help: string; placeholder: string }> = {
  frente: {
    title: "Palabras de la frente",
    help: "Una por línea. Se sortean al azar entre las que no se han usado: 1 por duelo, 5 distintas para la final y otra cada vez que tocas Cambiar palabra.",
    placeholder: "BALANCE\nFACTURA\nRETENCIÓN",
  },
  ahorcadito: {
    title: "Palabras del ahorcadito",
    help: 'Una por línea, en el orden en que se juegan. Pista opcional después de "|" (sale en pantalla).',
    placeholder: "IVA | Impuesto\nRENTA LÍQUIDA | Renta\nDOCUMENTO SOPORTE",
  },
  duelo: {
    title: "Preguntas del duelo",
    help: 'Una por línea: "pregunta | respuesta". La respuesta solo se ve en tu panel.',
    placeholder: "¿Qué significa RUT? | Registro Único Tributario\n¿Capital de Australia? | Canberra",
  },
  tingo: {
    title: "Palabras de arranque del Tingo",
    help: "Una por línea. Nunca salen en pantalla.",
    placeholder: "IVA\nACTIVO",
  },
};

function WordList({ mode, words, act, busy }: { mode: WordMode; words: WordItem[]; act: Act; busy: boolean }) {
  const [editing, setEditing] = useState(false);
  // Sin palabras se abre el editor solo; si llegan desde otro lado (otro admin, MCP, deshacer) se muestra la lista.
  const showEditor = editing || words.length === 0;
  const [text, setText] = useState(() => formatWordList(words));
  const [errors, setErrors] = useState<string[]>([]);
  const info = LIST_HELP[mode];
  const used = words.filter((w) => w.used).length;

  async function save() {
    const parsed = parseWordList(mode, text);
    setErrors(parsed.errors);
    if (parsed.errors.length) return;
    if (await act({ type: "words", mode, items: parsed.items })) setEditing(false);
  }

  return (
    <aside className={`${card} space-y-3 self-start`}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-base font-extrabold text-primary-dark">{info.title}</h2>
        <span className="text-xs font-bold text-muted">
          {used} de {words.length} usadas
        </span>
      </div>
      {showEditor ? (
        <>
          <p className="text-xs text-muted">{info.help}</p>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={12}
            placeholder={info.placeholder}
            className="w-full rounded-xl border border-line bg-white px-3 py-2 font-mono text-sm text-ink"
          />
          {errors.length > 0 && (
            <ul className="space-y-1 rounded-xl bg-danger/10 px-3 py-2 text-xs font-bold text-danger">
              {errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}
          <div className="flex gap-2">
            <button className={primary} disabled={busy} onClick={save}>
              Guardar lista
            </button>
            {words.length > 0 && (
              <button
                className={btn}
                onClick={() => {
                  setText(formatWordList(words));
                  setErrors([]);
                  setEditing(false);
                }}
              >
                Cancelar
              </button>
            )}
          </div>
        </>
      ) : (
        <>
          <ol className="max-h-[420px] space-y-1 overflow-y-auto">
            {words.map((w, i) => (
              <li key={w.id} className={`flex items-start gap-2 rounded-xl px-2 py-1.5 text-sm ${w.used ? "bg-bg text-muted" : ""}`}>
                <span className="w-5 shrink-0 text-right text-xs font-bold text-muted">{i + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className={`font-bold ${w.used ? "line-through" : "text-ink"}`}>{w.text}</span>
                  {w.extra && <span className="block text-xs text-muted">{mode === "duelo" ? "R: " : "Pista: "}{w.extra}</span>}
                </span>
                <button
                  className="shrink-0 text-[11px] font-bold text-primary underline disabled:opacity-40"
                  disabled={busy}
                  onClick={() => act({ type: "word-used", mode, id: w.id, used: !w.used })}
                >
                  {w.used ? "Liberar" : "Marcar usada"}
                </button>
              </li>
            ))}
          </ol>
          <button
            className={btn}
            onClick={() => {
              setText(formatWordList(words));
              setEditing(true);
            }}
          >
            ✎ Editar lista
          </button>
        </>
      )}
    </aside>
  );
}
