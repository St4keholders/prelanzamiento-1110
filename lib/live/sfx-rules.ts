import type { ScreenView } from "@/lib/live/types";

export const SFX = ["tick", "buzzer", "correct", "wrong", "win", "lose", "whoosh", "pop", "gold"] as const;
export type Sfx = (typeof SFX)[number];

const sum = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0);

/**
 * Qué efecto suena al pasar de una vista del proyector a la siguiente (uno solo, el más importante).
 * La primera vista (prev = null) no suena, para que abrir la pantalla no dispare nada.
 */
export function sfxFor(prev: ScreenView | null, next: ScreenView): Sfx | null {
  if (!prev) return null;
  if (prev.mode !== next.mode) return "whoosh";

  if (prev.mode === "ahorcadito" && next.mode === "ahorcadito") {
    if (next.wordNumber > prev.wordNumber) return "whoosh";
    if (next.status !== prev.status && next.status === "ganada") return "win";
    if (next.status !== prev.status && next.status === "perdida") return "lose";
    if (next.correctLetters.length > prev.correctLetters.length) return "correct";
    if (next.wrong > prev.wrong) return "wrong";
    if (next.turn !== null && next.turn !== prev.turn) return "pop";
    return null;
  }

  if (prev.mode === "frente" && next.mode === "frente") {
    if (next.places.length > prev.places.length) return "gold";
    if (next.revealed && next.revealed.word !== prev.revealed?.word) return "correct";
    if (next.finalWords && !prev.finalWords) return "correct";
    if (next.phase !== prev.phase && next.phase === "final") return "whoosh";
    const winners = (v: typeof next) => v.duels.filter((d) => d.winner !== null && d.b !== null).length;
    if (winners(next) > winners(prev)) return "win";
    if (next.current && next.current.index !== prev.current?.index) return "whoosh";
    if (next.current && prev.current && next.current.turn !== null && next.current.turn !== prev.current.turn) return "pop";
    return null;
  }

  if (prev.mode === "duelo" && next.mode === "duelo") {
    if (sum(next.wins) > sum(prev.wins)) return prev.current?.isGold ? "gold" : "win";
    if (next.round > prev.round) return "whoosh";
    if (next.question && next.question !== prev.question) return "whoosh";
    if (next.current && next.current.index !== prev.current?.index) return "pop";
    return null;
  }
  return null;
}

/** Tic en los últimos 5 segundos y chicharra al llegar a cero. */
export function sfxForClock(prev: number | null, next: number | null): Sfx | null {
  if (next === null || prev === null || next === prev) return null;
  if (next === 0 && prev > 0) return "buzzer";
  if (next >= 1 && next <= 5 && next < prev) return "tick";
  return null;
}
