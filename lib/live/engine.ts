/**
 * Reglas del evento en vivo. Funciones puras: reciben el estado y devuelven uno nuevo.
 * El servidor las aplica sobre la fila de `live_event`; los tests las usan directo.
 */
import { TABLES } from "@/lib/teams-catalog";
import { buildMask, classifyGuesses, isSolved, isValidLetter, normalizeChar, wordLetters } from "@/lib/word";
import type {
  AhorcaditoState,
  DueloState,
  FrenteState,
  LiveAction,
  LiveCore,
  LiveData,
  ScreenView,
  WordItem,
  WordMode,
} from "@/lib/live/types";

export const TABLE_NUMBERS: number[] = TABLES.map((t) => t.number);
export const FRENTE_TURN_SECONDS = 15;
export const FRENTE_FINAL_SECONDS = 5 * 60;
export const FRENTE_MAX_CLUES = 5;
export const AH_TURN_SECONDS = 10;
export const AH_MAX_WRONG = 6;
export const AH_LETTER_POINTS = 1;
export const AH_WORD_POINTS = 5;
export const DUELO_ROUNDS = 5;
export const DUELO_ANSWER_SECONDS = 5;
const UNDO_LIMIT = 30;

export class LiveError extends Error {}

export interface LiveCtx {
  now: number;
  random: () => number;
}

const emptyScores = () => Object.fromEntries(TABLE_NUMBERS.map((n) => [String(n), 0]));

export function initialFrente(): FrenteState {
  return { phase: "duelos", duels: [], current: null, final: { entries: [], places: [] } };
}
export function initialAhorcadito(): AhorcaditoState {
  return {
    current: null,
    played: [],
    guessed: [],
    wrong: 0,
    status: null,
    turn: null,
    nextStarter: TABLE_NUMBERS[0],
    solvedBy: null,
    scores: emptyScores(),
    lastEvent: null,
  };
}
export function initialDuelo(): DueloState {
  return { round: 0, pairs: [], current: null, questionId: null, wins: emptyScores() };
}

export function initialLive(): LiveData {
  return {
    screen: "espera",
    tables: [...TABLE_NUMBERS],
    timer: { endsAt: null, seconds: 0 },
    words: { frente: [], ahorcadito: [], duelo: [], tingo: [] },
    frente: initialFrente(),
    ahorcadito: initialAhorcadito(),
    duelo: initialDuelo(),
    tingo: { wordId: null },
    undo: [],
  };
}

/** Completa campos faltantes (fila vacía o versión anterior del estado). */
export function normalizeLive(raw: unknown): LiveData {
  const base = initialLive();
  if (!raw || typeof raw !== "object") return base;
  const r = raw as Partial<LiveData>;
  return {
    ...base,
    ...r,
    words: { ...base.words, ...(r.words ?? {}) },
    frente: { ...base.frente, ...(r.frente ?? {}) },
    ahorcadito: { ...base.ahorcadito, ...(r.ahorcadito ?? {}), scores: { ...emptyScores(), ...(r.ahorcadito?.scores ?? {}) } },
    duelo: { ...base.duelo, ...(r.duelo ?? {}), wins: { ...emptyScores(), ...(r.duelo?.wins ?? {}) } },
    tingo: { ...base.tingo, ...(r.tingo ?? {}) },
    tables:
      Array.isArray(r.tables) && r.tables.length >= 2
        ? r.tables.filter((n) => TABLE_NUMBERS.includes(n)).sort((a, b) => a - b)
        : base.tables,
    undo: Array.isArray(r.undo) ? r.undo : [],
  };
}

/** Mesa que sigue en orden entre las que juegan. */
export function tableAfter(table: number, tables: number[] = TABLE_NUMBERS): number {
  const next = tables.find((n) => n > table);
  return next ?? tables[0];
}

function shuffle<T>(items: T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function pairUp(random: () => number, tables: number[]): { a: number; b: number | null }[] {
  const order = shuffle(tables, random);
  const pairs: { a: number; b: number | null }[] = [];
  for (let i = 0; i < order.length; i += 2) pairs.push({ a: order[i], b: order[i + 1] ?? null });
  return pairs;
}

function makeId(random: () => number): string {
  return Math.floor(random() * 36 ** 8).toString(36).padStart(8, "0");
}

/** Toma la siguiente palabra sin usar (en orden de la lista) y la marca como usada. */
function takeWord(words: WordItem[], label: string): WordItem {
  const w = words.find((x) => !x.used);
  if (!w) throw new LiveError(`No quedan ${label} sin usar. Carga más en la lista.`);
  w.used = true;
  return w;
}

/** Sortea una palabra sin usar y la marca como usada (Juego de la frente). */
function drawWord(words: WordItem[], label: string, random: () => number): WordItem {
  const free = words.filter((x) => !x.used);
  if (free.length === 0) throw new LiveError(`No quedan ${label} sin usar. Carga más en la lista.`);
  const w = free[Math.floor(random() * free.length)];
  w.used = true;
  return w;
}

function stop(core: LiveCore) {
  core.timer = { endsAt: null, seconds: 0 };
}
function start(core: LiveCore, seconds: number, ctx: LiveCtx) {
  core.timer = { endsAt: ctx.now + seconds * 1000, seconds };
}

function snapshot(data: LiveData): LiveCore {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { undo, ...core } = data;
  return structuredClone(core);
}

function checkTable(table: number) {
  if (!TABLE_NUMBERS.includes(table)) throw new LiveError("Mesa no válida.");
}

export function applyLive(data: LiveData, action: LiveAction, ctx: LiveCtx): LiveData {
  if (action.type === "undo") {
    const prev = data.undo.at(-1);
    if (!prev) throw new LiveError("No hay nada para deshacer.");
    return { ...structuredClone(prev), undo: data.undo.slice(0, -1) };
  }
  if (action.type === "reset-all") {
    // Resultados en cero y pantalla en espera; las listas se conservan, todas sin usar.
    // Se guarda el estado anterior para poder devolverlo con Deshacer.
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { undo, ...fresh } = initialLive();
    const words = structuredClone(data.words);
    for (const list of Object.values(words)) for (const w of list) w.used = false;
    return { ...fresh, tables: [...data.tables], words, undo: [snapshot(data)] };
  }
  const before = snapshot(data);
  const next = snapshot(data);
  reduce(next, action, ctx);
  // Los cronómetros y el cambio de pantalla no llenan el historial de deshacer.
  const trivial = action.type === "timer" || action.type === "timer-stop" || action.type === "screen";
  const undo = trivial ? data.undo : [...data.undo, before].slice(-UNDO_LIMIT);
  return { ...next, undo };
}

function reduce(s: LiveCore, action: Exclude<LiveAction, { type: "undo" | "reset-all" }>, ctx: LiveCtx): void {
  switch (action.type) {
    case "screen":
      s.screen = action.mode;
      return;
    case "timer":
      start(s, action.seconds, ctx);
      return;
    case "timer-stop":
      stop(s);
      return;

    case "words": {
      const old = s.words[action.mode];
      const taken = new Set<string>();
      const ids = new Set(old.map((o) => o.id));
      s.words[action.mode] = action.items.map((it) => {
        const match = old.find(
          (o) => !taken.has(o.id) && o.text === it.text && o.extra === it.extra,
        );
        if (match) {
          taken.add(match.id);
          return { ...match };
        }
        let id = makeId(ctx.random);
        for (let n = 0; ids.has(id); n++) id = `${makeId(ctx.random)}${n}`;
        ids.add(id);
        return { id, text: it.text, extra: it.extra, used: false };
      });
      if (action.mode === "ahorcadito") {
        // Los índices jugados apuntan a posiciones de la lista: se recalculan por id.
        const oldIds = (idx: number) => old[idx]?.id;
        const pos = (id: string | undefined) => s.words.ahorcadito.findIndex((w) => w.id === id);
        s.ahorcadito.played = s.ahorcadito.played.map((i) => pos(oldIds(i))).filter((i) => i >= 0);
        if (s.ahorcadito.current !== null) {
          const p = pos(oldIds(s.ahorcadito.current));
          s.ahorcadito.current = p >= 0 ? p : null;
          if (p < 0) s.ahorcadito.status = null;
        }
      }
      return;
    }
    case "word-used": {
      const w = s.words[action.mode].find((x) => x.id === action.id);
      if (!w) throw new LiveError("Esa palabra ya no está en la lista.");
      w.used = action.used;
      return;
    }
    case "reset":
      resetMode(s, action.mode);
      return;
    case "tables": {
      const tables = [...new Set(action.tables)].sort((a, b) => a - b);
      tables.forEach(checkTable);
      if (tables.length < 2) throw new LiveError("Deben jugar al menos 2 mesas.");
      s.tables = tables;
      if (s.ahorcadito.turn !== null && !tables.includes(s.ahorcadito.turn)) s.ahorcadito.turn = null;
      if (!tables.includes(s.ahorcadito.nextStarter)) s.ahorcadito.nextStarter = tables[0];
      return;
    }
    case "frente-reveal": {
      if (action.index === null) {
        s.frente.revealed = null;
        return;
      }
      const duel = s.frente.duels[action.index];
      if (!duel || duel.winner === null || !duel.wordId) throw new LiveError("Ese duelo todavía no tiene ganador.");
      s.frente.revealed = action.index;
      return;
    }
    case "frente-reveal-final":
      if (s.frente.phase !== "final") throw new LiveError("La final no ha empezado.");
      s.frente.finalRevealed = action.show;
      return;

    // ---------------------------------------------------------------- Frente
    case "frente-sortear": {
      s.frente = initialFrente();
      s.frente.duels = pairUp(ctx.random, s.tables).map(({ a, b }) => ({
        a,
        b,
        wordId: null,
        turn: null,
        cluesA: 0,
        cluesB: 0,
        winner: b === null ? a : null,
      }));
      stop(s);
      return;
    }
    case "frente-start": {
      const duel = s.frente.duels[action.index];
      if (!duel) throw new LiveError("Primero sortea los duelos.");
      if (duel.winner !== null) throw new LiveError("Ese duelo ya tiene ganador.");
      s.frente.phase = "duelos";
      s.frente.revealed = null;
      s.frente.current = action.index;
      if (!duel.wordId) duel.wordId = drawWord(s.words.frente, "palabras de la frente", ctx.random).id;
      duel.turn = null;
      stop(s);
      return;
    }
    case "frente-turn": {
      const duel = currentFrente(s);
      duel.turn = action.side;
      if (action.side === "a") duel.cluesA += 1;
      else duel.cluesB += 1;
      stop(s); // El admin inicia los 15 s cuando se da la pista.
      return;
    }
    case "frente-miss": {
      const duel = currentFrente(s);
      if (duel.turn === null || duel.b === null) throw new LiveError("Primero da el turno a una mesa.");
      const other = duel.turn === "a" ? "b" : "a";
      duel.turn = other;
      if (other === "a") duel.cluesA += 1;
      else duel.cluesB += 1;
      stop(s);
      return;
    }
    case "frente-word": {
      if (s.frente.phase === "final") {
        const entry = s.frente.final.entries.find((e) => e.table === action.table);
        if (!entry) throw new LiveError("Esa mesa no está en la final.");
        entry.wordId = drawWord(s.words.frente, "palabras de la frente", ctx.random).id;
        return;
      }
      const duel = currentFrente(s);
      duel.wordId = drawWord(s.words.frente, "palabras de la frente", ctx.random).id;
      duel.turn = null;
      duel.cluesA = 0;
      duel.cluesB = 0;
      stop(s);
      return;
    }
    case "frente-win": {
      const duel = currentFrente(s);
      if (action.table !== duel.a && action.table !== duel.b) throw new LiveError("Esa mesa no está en el duelo.");
      duel.winner = action.table;
      duel.turn = null;
      s.frente.current = null;
      stop(s);
      return;
    }
    case "frente-cancel": {
      const duel = currentFrente(s);
      duel.turn = null;
      s.frente.current = null;
      stop(s);
      return;
    }
    case "frente-unwin": {
      if (s.frente.phase === "final") throw new LiveError("Vuelve a los duelos para quitar un ganador.");
      const duel = s.frente.duels[action.index];
      if (!duel) throw new LiveError("Ese duelo no existe.");
      if (duel.b === null) throw new LiveError("Esa mesa pasa directo.");
      duel.winner = null;
      return;
    }
    case "frente-slot":
      setSlot(s.frente.duels, action.index, action.side, action.table, s.frente.current, s.tables);
      return;
    case "frente-final": {
      const pending = s.frente.duels.filter((d) => d.winner === null).length;
      if (s.frente.duels.length === 0) throw new LiveError("Primero sortea y juega los duelos.");
      if (pending > 0) throw new LiveError(`Faltan ${pending} duelos por terminar.`);
      const tables = s.frente.duels.map((d) => d.winner as number);
      if (tables.length > s.words.frente.filter((w) => !w.used).length) {
        throw new LiveError(`La final necesita ${tables.length} palabras sin usar. Carga más.`);
      }
      s.frente.phase = "final";
      s.frente.current = null;
      s.frente.revealed = null;
      s.frente.finalRevealed = false;
      s.frente.final = {
        entries: tables.map((table) => ({ table, wordId: drawWord(s.words.frente, "palabras", ctx.random).id })),
        places: [],
      };
      stop(s);
      return;
    }
    case "frente-duelos":
      s.frente.phase = "duelos";
      stop(s);
      return;
    case "frente-place": {
      const { final } = s.frente;
      if (s.frente.phase !== "final") throw new LiveError("La final no ha empezado.");
      if (!final.entries.some((e) => e.table === action.table)) throw new LiveError("Esa mesa no está en la final.");
      if (final.places.includes(action.table)) throw new LiveError("Esa mesa ya adivinó.");
      final.places.push(action.table);
      return;
    }
    case "frente-unplace":
      s.frente.final.places.pop();
      return;

    // ------------------------------------------------------------ Ahorcadito
    case "ah-start": {
      const ah = s.ahorcadito;
      if (ah.status === "jugando") throw new LiveError("Termina la palabra actual antes de pasar a otra.");
      const list = s.words.ahorcadito;
      const index = action.index ?? list.findIndex((w) => !w.used);
      const word = list[index];
      if (!word) throw new LiveError("No quedan palabras del ahorcadito. Carga más.");
      if (wordLetters(word.text).size === 0) throw new LiveError("Esa palabra no tiene letras.");
      word.used = true;
      ah.current = index;
      if (!ah.played.includes(index)) ah.played.push(index);
      ah.guessed = [];
      ah.wrong = 0;
      ah.status = "jugando";
      ah.turn = null; // El admin escoge qué mesa empieza.
      ah.solvedBy = null;
      ah.lastEvent = null;
      stop(s);
      return;
    }
    case "ah-turn": {
      const ah = s.ahorcadito;
      checkTable(action.table);
      if (!s.tables.includes(action.table)) throw new LiveError(`La mesa ${action.table} no está jugando esta noche.`);
      if (ah.status !== "jugando") throw new LiveError("Primero empieza una palabra.");
      ah.turn = action.table;
      stop(s); // El cronómetro lo inicia el admin cuando la mesa está lista.
      return;
    }
    case "ah-letter": {
      const { ah, word, table } = playingAh(s);
      const letter = normalizeChar(action.letter);
      if (!isValidLetter(letter)) throw new LiveError("Letra no válida.");
      if (ah.guessed.includes(letter)) throw new LiveError(`La ${letter} ya se dijo.`);
      ah.guessed.push(letter);
      if (wordLetters(word.text).has(letter)) {
        ah.scores[table] = (ah.scores[table] ?? 0) + AH_LETTER_POINTS;
        if (isSolved(word.text, ah.guessed)) {
          ah.scores[table] += AH_WORD_POINTS;
          endAh(s, "ganada", table, `Mesa ${table}: la ${letter} completa la palabra · +${AH_LETTER_POINTS + AH_WORD_POINTS}`);
        } else {
          // Acertó: la misma mesa sigue jugando.
          ah.lastEvent = `Mesa ${table}: la ${letter} está · +${AH_LETTER_POINTS}`;
          stop(s);
        }
      } else {
        missAh(s, table, `Mesa ${table}: la ${letter} no está`);
      }
      return;
    }
    case "ah-guess": {
      const { ah, word, table } = playingAh(s);
      if (action.correct) {
        ah.scores[table] = (ah.scores[table] ?? 0) + AH_WORD_POINTS;
        for (const l of wordLetters(word.text)) if (!ah.guessed.includes(l)) ah.guessed.push(l);
        endAh(s, "ganada", table, `¡Mesa ${table} adivinó la palabra! · +${AH_WORD_POINTS}`);
      } else {
        missAh(s, table, `Mesa ${table} arriesgó y falló`);
      }
      return;
    }
    case "ah-pass": {
      const { table } = playingAh(s);
      s.ahorcadito.lastEvent = `Mesa ${table}: se acabó el tiempo`;
      releaseAhTurn(s, table);
      return;
    }
    case "ah-score": {
      checkTable(action.table);
      const k = String(action.table);
      s.ahorcadito.scores[k] = (s.ahorcadito.scores[k] ?? 0) + action.delta;
      return;
    }

    // ----------------------------------------------------------------- Duelo
    case "duelo-sortear": {
      const d = s.duelo;
      if (d.current !== null) {
        throw new LiveError("Termina el duelo en curso antes de sortear otra ronda.");
      }
      d.round += 1;
      d.pairs = pairUp(ctx.random, s.tables).map(({ a, b }) => ({ a, b, winner: null }));
      d.current = null;
      d.questionId = null;
      stop(s);
      return;
    }
    case "duelo-start": {
      const pair = s.duelo.pairs[action.index];
      if (!pair) throw new LiveError("Primero sortea la ronda.");
      if (pair.b === null) throw new LiveError("Esa mesa no tiene rival en esta ronda.");
      if (pair.winner !== null) throw new LiveError("Ese duelo ya tiene ganador.");
      s.duelo.current = action.index;
      s.duelo.questionId = null;
      stop(s);
      return;
    }
    case "duelo-question": {
      if (s.duelo.current === null) throw new LiveError("Escoge qué duelo se juega.");
      s.duelo.questionId = takeWord(s.words.duelo, "preguntas del duelo").id;
      stop(s);
      return;
    }
    case "duelo-win": {
      const d = s.duelo;
      const pair = d.current === null ? undefined : d.pairs[d.current];
      if (!pair) throw new LiveError("No hay duelo en curso.");
      if (action.table !== pair.a && action.table !== pair.b) throw new LiveError("Esa mesa no está en el duelo.");
      pair.winner = action.table;
      d.wins[action.table] = (d.wins[action.table] ?? 0) + 1;
      d.current = null;
      d.questionId = null;
      stop(s);
      return;
    }
    case "duelo-cancel": {
      if (s.duelo.current === null) throw new LiveError("No hay duelo en curso.");
      s.duelo.current = null;
      s.duelo.questionId = null;
      stop(s);
      return;
    }
    case "duelo-unwin": {
      const pair = s.duelo.pairs[action.index];
      if (!pair || pair.winner === null) throw new LiveError("Ese duelo no tiene ganador.");
      const k = String(pair.winner);
      s.duelo.wins[k] = Math.max(0, (s.duelo.wins[k] ?? 0) - 1);
      pair.winner = null;
      return;
    }
    case "duelo-slot":
      setSlot(s.duelo.pairs, action.index, action.side, action.table, s.duelo.current, s.tables);
      return;
    case "duelo-resortear": {
      const d = s.duelo;
      if (d.round === 0) throw new LiveError("Primero sortea la ronda 1.");
      // Los duelos ya ganados de esta ronda se descuentan antes de volver a sortear.
      for (const p of d.pairs) {
        if (p.winner !== null && p.b !== null) {
          const k = String(p.winner);
          d.wins[k] = Math.max(0, (d.wins[k] ?? 0) - 1);
        }
      }
      d.pairs = pairUp(ctx.random, s.tables).map(({ a, b }) => ({ a, b, winner: null }));
      d.current = null;
      d.questionId = null;
      stop(s);
      return;
    }
    case "duelo-score": {
      checkTable(action.table);
      const k = String(action.table);
      s.duelo.wins[k] = Math.max(0, (s.duelo.wins[k] ?? 0) + action.delta);
      return;
    }

    // ----------------------------------------------------------------- Tingo
    case "tingo-word":
      s.tingo.wordId = takeWord(s.words.tingo, "palabras del Tingo").id;
      return;
  }
}

/**
 * Cambia a mano la mesa de un lado de un duelo. Si esa mesa ya estaba en otro duelo,
 * se intercambian para que ninguna quede repetida ni por fuera.
 */
function setSlot(
  pairs: { a: number; b: number | null; winner: number | null }[],
  index: number,
  side: "a" | "b",
  table: number,
  current: number | null,
  tables: number[],
) {
  checkTable(table);
  if (!tables.includes(table)) throw new LiveError(`La mesa ${table} no está jugando esta noche.`);
  const pair = pairs[index];
  if (!pair) throw new LiveError("Ese duelo no existe.");
  const locked = (i: number) => pairs[i].winner !== null || i === current;
  if (locked(index)) throw new LiveError("Ese duelo ya empezó o tiene ganador: cancélalo o quítale el ganador primero.");
  const old = pair[side];
  if (old === table) return;
  const otherIndex = pairs.findIndex((p) => p.a === table || p.b === table);
  if (otherIndex >= 0) {
    if (otherIndex !== index && locked(otherIndex)) {
      throw new LiveError(`La mesa ${table} está en un duelo que ya empezó o tiene ganador.`);
    }
    const other = pairs[otherIndex];
    if (other.a === table && old === null) throw new LiveError("Cambia primero el otro lado del duelo.");
    if (other.a === table) other.a = old as number;
    else other.b = old;
  }
  pair[side] = table;
  // Una mesa que pasaba directo deja de tener ganador automático.
  for (const p of pairs) if (p.b === null) p.winner = p.a;
}

function resetMode(s: LiveCore, mode: WordMode) {
  for (const w of s.words[mode]) w.used = false;
  if (mode === "frente") s.frente = initialFrente();
  if (mode === "ahorcadito") s.ahorcadito = initialAhorcadito();
  if (mode === "duelo") s.duelo = initialDuelo();
  if (mode === "tingo") s.tingo = { wordId: null };
  if (s.screen === mode) stop(s);
}

function currentFrente(s: LiveCore) {
  const duel = s.frente.current === null ? undefined : s.frente.duels[s.frente.current];
  if (!duel) throw new LiveError("No hay un duelo en curso.");
  return duel;
}

function playingAh(s: LiveCore) {
  const ah = s.ahorcadito;
  const word = ah.current === null ? undefined : s.words.ahorcadito[ah.current];
  if (ah.status !== "jugando" || !word) throw new LiveError("No hay una palabra en juego.");
  if (ah.turn === null) throw new LiveError("Escoge primero qué mesa tiene el turno.");
  return { ah, word, table: ah.turn };
}

/** Suelta el turno: el admin escoge qué mesa sigue (se sugiere la siguiente en orden). */
function releaseAhTurn(s: LiveCore, table: number) {
  s.ahorcadito.turn = null;
  s.ahorcadito.nextStarter = tableAfter(table, s.tables);
  stop(s);
}

function missAh(s: LiveCore, table: number, event: string) {
  const ah = s.ahorcadito;
  ah.wrong += 1;
  if (ah.wrong >= AH_MAX_WRONG) {
    endAh(s, "perdida", null, `${event} · Muñeco completo: nadie gana esta palabra`);
    return;
  }
  ah.lastEvent = event;
  releaseAhTurn(s, table);
}

function endAh(s: LiveCore, status: "ganada" | "perdida", winner: number | null, event: string) {
  const ah = s.ahorcadito;
  const last = ah.turn ?? ah.nextStarter;
  ah.status = status;
  ah.solvedBy = winner;
  ah.lastEvent = event;
  ah.nextStarter = tableAfter(last, s.tables);
  ah.turn = null;
  stop(s);
}

// ---------------------------------------------------------------------------
// Vista del proyector (sin secretos)
// ---------------------------------------------------------------------------

export function screenView(s: LiveCore): ScreenView {
  switch (s.screen) {
    case "espera":
      return { mode: "espera" };
    case "tingo":
      return { mode: "tingo" };
    case "frente": {
      const f = s.frente;
      const cur = f.current === null ? undefined : f.duels[f.current];
      return {
        mode: "frente",
        phase: f.phase,
        duels: f.duels.map(({ a, b, winner }) => ({ a, b, winner })),
        current:
          cur && f.current !== null
            ? { index: f.current, a: cur.a, b: cur.b, turn: cur.turn, cluesA: cur.cluesA, cluesB: cur.cluesB }
            : null,
        finalTables: f.final.entries.map((e) => e.table),
        places: [...f.final.places],
        revealed: (() => {
          const d = f.revealed === null || f.revealed === undefined ? undefined : f.duels[f.revealed];
          const w = d?.wordId ? s.words.frente.find((x) => x.id === d.wordId) : undefined;
          return d && w && d.winner !== null && f.phase === "duelos" && f.current === null
            ? { a: d.a, b: d.b, winner: d.winner, word: w.text }
            : null;
        })(),
        finalWords:
          f.phase === "final" && f.finalRevealed
            ? Object.fromEntries(
                f.final.entries.map((e) => [String(e.table), s.words.frente.find((x) => x.id === e.wordId)?.text ?? ""]),
              )
            : null,
      };
    }
    case "ahorcadito": {
      const ah = s.ahorcadito;
      const word = ah.current === null ? undefined : s.words.ahorcadito[ah.current];
      const finished = ah.status === "ganada" || ah.status === "perdida";
      const shown = word ? (finished ? [...wordLetters(word.text)] : ah.guessed) : [];
      const { correct, wrong } = word ? classifyGuesses(word.text, ah.guessed) : { correct: [], wrong: [] };
      return {
        mode: "ahorcadito",
        wordNumber: ah.played.length,
        totalWords: s.words.ahorcadito.length,
        mask: word ? buildMask(word.text, shown) : null,
        hint: word?.extra ?? "",
        wrongLetters: wrong,
        correctLetters: correct,
        wrong: ah.wrong,
        maxWrong: AH_MAX_WRONG,
        status: ah.status,
        turn: ah.turn,
        solvedBy: ah.solvedBy,
        scores: { ...ah.scores },
        lastEvent: ah.lastEvent,
        tables: [...s.tables],
      };
    }
    case "duelo": {
      const d = s.duelo;
      const pair = d.current === null ? undefined : d.pairs[d.current];
      const q = d.questionId ? s.words.duelo.find((w) => w.id === d.questionId) : undefined;
      return {
        mode: "duelo",
        round: d.round,
        totalRounds: DUELO_ROUNDS,
        pairs: d.pairs.map((p) => ({ ...p })),
        current:
          pair && d.current !== null
            ? { index: d.current, a: pair.a, b: pair.b, isGold: isGoldDuel(d, d.current) }
            : null,
        question: q?.text ?? null,
        wins: { ...d.wins },
        tables: [...s.tables],
      };
    }
  }
}

/** El último duelo de la última ronda vale el bono de libro. */
export function isGoldDuel(d: DueloState, index: number): boolean {
  if (d.round < DUELO_ROUNDS) return false;
  const playable = d.pairs.map((p, i) => (p.b === null ? -1 : i)).filter((i) => i >= 0);
  const pendingOthers = playable.filter((i) => i !== index && d.pairs[i].winner === null);
  return pendingOthers.length === 0;
}

/** Mesas ordenadas por puntaje (desc), con empate por número de mesa. */
export function ranking(scores: Record<string, number>, tables: number[] = TABLE_NUMBERS): { table: number; points: number }[] {
  return tables.map((table) => ({ table, points: scores[table] ?? 0 })).sort(
    (x, y) => y.points - x.points || x.table - y.table,
  );
}

// ---------------------------------------------------------------------------
// Carga de listas: una por línea, "texto | extra".
// ---------------------------------------------------------------------------

export function parseWordList(mode: WordMode, raw: string): { items: { text: string; extra: string }[]; errors: string[] } {
  const items: { text: string; extra: string }[] = [];
  const errors: string[] = [];
  raw.split(/\r?\n/).forEach((line, i) => {
    const clean = line.trim();
    if (!clean) return;
    const [first, ...rest] = clean.split("|");
    let text = first.trim().replace(/\s+/g, " ");
    const extra = rest.join("|").trim().replace(/\s+/g, " ");
    if (mode === "ahorcadito") {
      text = text.toLocaleUpperCase("es-CO");
      if (!/^[A-ZÁÉÍÓÚÜÑ][A-ZÁÉÍÓÚÜÑ .\-]*$/.test(text)) {
        errors.push(`Línea ${i + 1}: "${text}" solo puede tener letras, espacios, guiones o puntos.`);
        return;
      }
    }
    if (mode === "duelo" && !extra) {
      errors.push(`Línea ${i + 1}: falta la respuesta (escribe "pregunta | respuesta").`);
      return;
    }
    if (text.length > 200 || extra.length > 200) {
      errors.push(`Línea ${i + 1}: es demasiado larga (máximo 200 caracteres).`);
      return;
    }
    items.push({ text, extra });
  });
  if (items.length > 200) errors.push("Máximo 200 líneas por lista.");
  return { items, errors };
}

export function formatWordList(words: WordItem[]): string {
  return words.map((w) => (w.extra ? `${w.text} | ${w.extra}` : w.text)).join("\n");
}
