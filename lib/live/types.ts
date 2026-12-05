/**
 * Evento en vivo (5 dic): estado que maneja el panel admin y que ve el proyector.
 * Todo vive en una sola fila jsonb (`live_event.data`); las reglas están en `engine.ts`.
 */

export const LIVE_MODES = ["espera", "frente", "ahorcadito", "duelo", "tingo"] as const;
export type LiveMode = (typeof LIVE_MODES)[number];

/** Juegos que tienen lista de palabras. */
export const WORD_MODES = ["frente", "ahorcadito", "duelo", "tingo"] as const;
export type WordMode = (typeof WORD_MODES)[number];

export const MODE_LABELS: Record<LiveMode, string> = {
  espera: "Pantalla de espera",
  frente: "Juego de la frente",
  ahorcadito: "Ahorcadito en vivo",
  duelo: "Duelo 1vs1",
  tingo: "Tingo Tingo Tango",
};

/** text = palabra o pregunta; extra = pista (ahorcadito) o respuesta (duelo). */
export interface WordItem {
  id: string;
  text: string;
  extra: string;
  used: boolean;
}

/** Cronómetro único. endsAt en ms (reloj del servidor); null = detenido. */
export interface LiveTimer {
  endsAt: number | null;
  seconds: number;
}

export interface FrenteDuel {
  a: number;
  /** null = pasa directo (número impar de mesas). */
  b: number | null;
  wordId: string | null;
  turn: "a" | "b" | null;
  cluesA: number;
  cluesB: number;
  winner: number | null;
}

export interface FrenteState {
  phase: "duelos" | "final";
  /** Duelo terminado cuya palabra se está mostrando en pantalla. */
  revealed?: number | null;
  /** En la final: mostrar en pantalla la palabra de cada mesa. */
  finalRevealed?: boolean;
  duels: FrenteDuel[];
  current: number | null;
  final: {
    entries: { table: number; wordId: string | null }[];
    /** Mesas en el orden en que adivinaron. */
    places: number[];
  };
}

export interface AhorcaditoState {
  /** Índice de la palabra en juego dentro de words.ahorcadito. */
  current: number | null;
  /** Índices ya jugados, en orden. */
  played: number[];
  guessed: string[];
  wrong: number;
  status: "jugando" | "ganada" | "perdida" | null;
  turn: number | null;
  /** Mesa sugerida para el siguiente turno (la que sigue en orden); el admin decide. */
  nextStarter: number;
  solvedBy: number | null;
  scores: Record<string, number>;
  lastEvent: string | null;
}

export interface DueloPair {
  a: number;
  b: number | null;
  winner: number | null;
}

export interface DueloState {
  round: number;
  pairs: DueloPair[];
  current: number | null;
  questionId: string | null;
  wins: Record<string, number>;
}

export interface TingoState {
  wordId: string | null;
}

export interface LiveCore {
  screen: LiveMode;
  /** Mesas que juegan esta noche (las demás no entran a sorteos, turnos ni marcadores). */
  tables: number[];
  timer: LiveTimer;
  words: Record<WordMode, WordItem[]>;
  frente: FrenteState;
  ahorcadito: AhorcaditoState;
  duelo: DueloState;
  tingo: TingoState;
}

export interface LiveData extends LiveCore {
  /** Estados anteriores para "Deshacer" (el más reciente al final). */
  undo: LiveCore[];
}

export type LiveAction =
  | { type: "screen"; mode: LiveMode }
  | { type: "timer"; seconds: number }
  | { type: "timer-stop" }
  | { type: "words"; mode: WordMode; items: { text: string; extra: string }[] }
  | { type: "word-used"; mode: WordMode; id: string; used: boolean }
  | { type: "reset"; mode: WordMode }
  | { type: "undo" }
  | { type: "tables"; tables: number[] }
  | { type: "frente-reveal"; index: number | null }
  | { type: "frente-reveal-final"; show: boolean }
  | { type: "reset-all" }
  | { type: "frente-sortear" }
  | { type: "frente-start"; index: number }
  | { type: "frente-turn"; side: "a" | "b" }
  | { type: "frente-miss" }
  | { type: "frente-word"; table?: number }
  | { type: "frente-win"; table: number }
  | { type: "frente-cancel" }
  | { type: "frente-unwin"; index: number }
  | { type: "frente-slot"; index: number; side: "a" | "b"; table: number }
  | { type: "frente-final" }
  | { type: "frente-duelos" }
  | { type: "frente-place"; table: number }
  | { type: "frente-unplace" }
  | { type: "ah-start"; index?: number }
  | { type: "ah-letter"; letter: string }
  | { type: "ah-guess"; correct: boolean }
  | { type: "ah-pass" }
  | { type: "ah-turn"; table: number }
  | { type: "ah-score"; table: number; delta: number }
  | { type: "duelo-sortear" }
  | { type: "duelo-start"; index: number }
  | { type: "duelo-question" }
  | { type: "duelo-win"; table: number }
  | { type: "duelo-cancel" }
  | { type: "duelo-unwin"; index: number }
  | { type: "duelo-slot"; index: number; side: "a" | "b"; table: number }
  | { type: "duelo-resortear" }
  | { type: "duelo-score"; table: number; delta: number }
  | { type: "tingo-word" };

/** Lo que ve el proyector: nunca palabras de la frente, respuestas ni palabras del Tingo. */
export type ScreenView =
  | { mode: "espera" }
  | { mode: "tingo" }
  | {
      mode: "frente";
      phase: FrenteState["phase"];
      duels: { a: number; b: number | null; winner: number | null }[];
      current: { index: number; a: number; b: number | null; turn: "a" | "b" | null; cluesA: number; cluesB: number } | null;
      finalTables: number[];
      places: number[];
      /** Palabra de un duelo ya terminado que el admin decidió mostrar. */
      revealed: { a: number; b: number | null; winner: number | null; word: string } | null;
      /** Palabras de la final por mesa, solo si el admin las mostró. */
      finalWords: Record<string, string> | null;
    }
  | {
      mode: "ahorcadito";
      wordNumber: number;
      totalWords: number;
      mask: import("@/lib/word").Mask | null;
      hint: string;
      wrongLetters: string[];
      correctLetters: string[];
      wrong: number;
      maxWrong: number;
      status: AhorcaditoState["status"];
      turn: number | null;
      solvedBy: number | null;
      scores: Record<string, number>;
      lastEvent: string | null;
      tables: number[];
    }
  | {
      mode: "duelo";
      round: number;
      totalRounds: number;
      pairs: DueloPair[];
      current: { index: number; a: number; b: number | null; isGold: boolean } | null;
      question: string | null;
      wins: Record<string, number>;
      tables: number[];
    };

export interface ScreenPayload {
  view: ScreenView;
  timer: LiveTimer;
  serverNow: number;
}
