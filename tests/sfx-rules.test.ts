import { describe, expect, it } from "vitest";
import { sfxFor, sfxForClock } from "@/lib/live/sfx-rules";
import type { ScreenView } from "@/lib/live/types";

const ah = (o: Partial<Extract<ScreenView, { mode: "ahorcadito" }>> = {}): ScreenView => ({
  mode: "ahorcadito",
  wordNumber: 1,
  totalWords: 8,
  mask: null,
  hint: "",
  wrongLetters: [],
  correctLetters: [],
  wrong: 0,
  maxWrong: 6,
  status: "jugando",
  turn: 1,
  solvedBy: null,
  scores: {},
  lastEvent: null,
  tables: [1, 2, 3],
  ...o,
});

describe("efectos del evento", () => {
  it("no suena al abrir la pantalla y suena al cambiar de juego", () => {
    expect(sfxFor(null, ah())).toBeNull();
    expect(sfxFor({ mode: "espera" }, ah())).toBe("whoosh");
  });
  it("ahorcadito: acierto, error, palabra ganada o perdida, turno", () => {
    expect(sfxFor(ah(), ah({ correctLetters: ["A"] }))).toBe("correct");
    expect(sfxFor(ah(), ah({ wrong: 1, wrongLetters: ["Z"] }))).toBe("wrong");
    expect(sfxFor(ah(), ah({ status: "ganada", correctLetters: ["A"] }))).toBe("win");
    expect(sfxFor(ah({ wrong: 5 }), ah({ status: "perdida", wrong: 6 }))).toBe("lose");
    expect(sfxFor(ah({ turn: null }), ah({ turn: 4 }))).toBe("pop");
    expect(sfxFor(ah(), ah())).toBeNull();
  });
  it("duelo: el duelo de oro suena distinto", () => {
    const base = { mode: "duelo" as const, round: 5, totalRounds: 5, pairs: [], question: "¿?", wins: { "1": 0 }, tables: [1, 2] };
    const gold = { ...base, current: { index: 4, a: 1, b: 2, isGold: true } };
    expect(sfxFor(gold, { ...base, current: null, question: null, wins: { "1": 1 } })).toBe("gold");
  });
  it("reloj: tic en los últimos 5 s y chicharra en cero", () => {
    expect(sfxForClock(7, 6)).toBeNull();
    expect(sfxForClock(6, 5)).toBe("tick");
    expect(sfxForClock(1, 0)).toBe("buzzer");
    expect(sfxForClock(null, 10)).toBeNull();
    expect(sfxForClock(0, null)).toBeNull();
  });
});
