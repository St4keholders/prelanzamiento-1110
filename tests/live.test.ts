import { describe, expect, it } from "vitest";
import {
  AH_MAX_WRONG,
  LiveError,
  applyLive,
  initialLive,
  isGoldDuel,
  normalizeLive,
  parseWordList,
  ranking,
  screenView,
  type LiveCtx,
} from "@/lib/live/engine";
import type { LiveAction, LiveData } from "@/lib/live/types";

function seq(): () => number {
  let x = 12345;
  return () => {
    x = (x * 9301 + 49297) % 233280;
    return x / 233280;
  };
}
const ctx: LiveCtx = { now: 1_000_000, random: seq() };

function run(data: LiveData, ...actions: LiveAction[]): LiveData {
  return actions.reduce((d, a) => applyLive(d, a, ctx), data);
}

function withWords(): LiveData {
  return run(
    initialLive(),
    { type: "words", mode: "ahorcadito", items: [{ text: "IVA", extra: "Impuesto" }, { text: "RUT", extra: "" }] },
    {
      type: "words",
      mode: "frente",
      items: Array.from({ length: 12 }, (_, i) => ({ text: `PALABRA${i}`, extra: "" })),
    },
    {
      type: "words",
      mode: "duelo",
      items: [
        { text: "¿Capital de Colombia?", extra: "Bogotá" },
        { text: "¿Cuánto es 2+2?", extra: "4" },
      ],
    },
  );
}

describe("ahorcadito en vivo", () => {
  it("el admin escoge la mesa; si acierta sigue la misma, si falla el turno queda libre", () => {
    let d = run(withWords(), { type: "ah-start" });
    expect(d.ahorcadito.turn).toBeNull();
    expect(() => run(d, { type: "ah-letter", letter: "I" })).toThrow(/Escoge/);
    d = run(d, { type: "ah-turn", table: 4 });
    expect(d.timer.endsAt).toBeNull(); // el cronómetro no arranca solo
    d = run(d, { type: "timer", seconds: 10 }, { type: "ah-letter", letter: "i" });
    expect(d.ahorcadito.scores["4"]).toBe(1);
    expect(d.ahorcadito.turn).toBe(4); // acertó: sigue la misma mesa
    expect(d.timer.endsAt).toBeNull();
    d = run(d, { type: "ah-letter", letter: "Z" });
    expect(d.ahorcadito.wrong).toBe(1);
    expect(d.ahorcadito.turn).toBeNull(); // falló: el admin escoge quién sigue
    expect(d.ahorcadito.nextStarter).toBe(5); // sugerida
    d = run(d, { type: "ah-turn", table: 9 }, { type: "ah-letter", letter: "V" }, { type: "ah-letter", letter: "A" });
    expect(d.ahorcadito.status).toBe("ganada");
    expect(d.ahorcadito.solvedBy).toBe(9);
    expect(d.ahorcadito.scores["9"]).toBe(7);
    expect(d.ahorcadito.turn).toBeNull();
  });

  it("arriesgar bien da +5; muñeco completo cierra la palabra", () => {
    let d = run(withWords(), { type: "ah-start" }, { type: "ah-turn", table: 1 }, { type: "ah-guess", correct: true });
    expect(d.ahorcadito.scores["1"]).toBe(5);
    d = run(d, { type: "ah-start" });
    expect(d.words.ahorcadito[d.ahorcadito.current!].text).toBe("RUT");
    for (let i = 0; i < AH_MAX_WRONG; i++) d = run(d, { type: "ah-turn", table: (i % 10) + 1 }, { type: "ah-guess", correct: false });
    expect(d.ahorcadito.status).toBe("perdida");
    const view = screenView({ ...d, screen: "ahorcadito" });
    if (view.mode !== "ahorcadito") throw new Error();
    expect(view.mask?.flat().map((c) => c.char).join("")).toBe("RUT");
  });

  it("se acabó el tiempo suelta el turno sin contar fallo, y no deja empezar otra palabra a mitad", () => {
    const d = run(withWords(), { type: "ah-start" }, { type: "ah-turn", table: 10 }, { type: "ah-pass" });
    expect(d.ahorcadito.turn).toBeNull();
    expect(d.ahorcadito.wrong).toBe(0);
    expect(d.ahorcadito.nextStarter).toBe(1);
    expect(() => run(d, { type: "ah-start" })).toThrow(LiveError);
  });

  it("la pantalla no muestra letras sin adivinar", () => {
    const d = run(
      withWords(),
      { type: "screen", mode: "ahorcadito" },
      { type: "ah-start" },
      { type: "ah-turn", table: 1 },
      { type: "ah-letter", letter: "A" },
    );
    const view = screenView(d);
    expect(JSON.stringify(view)).not.toContain("IVA");
    if (view.mode !== "ahorcadito") throw new Error();
    expect(view.hint).toBe("Impuesto");
  });
});

describe("juego de la frente", () => {
  it("sortea 5 duelos, juega y arma la final con palabras distintas", () => {
    let d = run(withWords(), { type: "frente-sortear" });
    expect(d.frente.duels).toHaveLength(5);
    const all = d.frente.duels.flatMap((x) => [x.a, x.b]).sort((a, b) => a! - b!);
    expect(all).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(() => run(d, { type: "frente-final" })).toThrow(/Faltan 5/);
    for (let i = 0; i < 5; i++) {
      d = run(d, { type: "frente-start", index: i }, { type: "frente-turn", side: "a" });
      expect(d.timer.endsAt).toBeNull();
      d = run(d, { type: "frente-win", table: d.frente.duels[i].a });
    }
    d = run(d, { type: "frente-final" });
    const ids = d.frente.final.entries.map((e) => e.wordId);
    expect(new Set(ids).size).toBe(5);
    d = run(d, { type: "frente-place", table: d.frente.final.entries[2].table });
    expect(d.frente.final.places).toHaveLength(1);
    const view = screenView({ ...d, screen: "frente" });
    expect(JSON.stringify(view)).not.toContain("PALABRA");
  });

  it("se equivocó: pasa el turno a la otra mesa sin arrancar el tiempo", () => {
    let d = run(withWords(), { type: "frente-sortear" }, { type: "frente-start", index: 0 }, { type: "frente-turn", side: "a" });
    d = run(d, { type: "timer", seconds: 15 }, { type: "frente-miss" });
    expect(d.frente.duels[0].turn).toBe("b");
    expect(d.frente.duels[0].cluesB).toBe(1);
    expect(d.timer.endsAt).toBeNull();
    d = run(d, { type: "frente-miss" });
    expect(d.frente.duels[0].turn).toBe("a");
    expect(d.frente.duels[0].cluesA).toBe(2);
  });

  it("las palabras de la frente salen al azar, sin repetir", () => {
    const items = Array.from({ length: 12 }, (_, i) => ({ text: `P${i}`, extra: "" }));
    const firsts = new Set<string>();
    for (let seed = 1; seed <= 6; seed++) {
      let x = seed * 7919;
      const random = () => ((x = (x * 9301 + 49297) % 233280) / 233280);
      let d = applyLive(initialLive(), { type: "words", mode: "frente", items }, { now: 0, random });
      d = applyLive(d, { type: "frente-sortear" }, { now: 0, random });
      d = applyLive(d, { type: "frente-start", index: 0 }, { now: 0, random });
      firsts.add(d.words.frente.find((w) => w.id === d.frente.duels[0].wordId)!.text);
      d = applyLive(d, { type: "frente-word" }, { now: 0, random });
      expect(d.words.frente.filter((w) => w.used)).toHaveLength(2);
    }
    expect(firsts.size).toBeGreaterThan(1);
  });

  it("cambiar palabra reinicia las pistas del duelo", () => {
    let d = run(withWords(), { type: "frente-sortear" }, { type: "frente-start", index: 0 });
    const first = d.frente.duels[0].wordId;
    d = run(d, { type: "frente-turn", side: "a" }, { type: "frente-word" });
    expect(d.frente.duels[0].wordId).not.toBe(first);
    expect(d.frente.duels[0].cluesA).toBe(0);
  });
});

describe("duelo 1vs1", () => {
  it("cuenta duelos ganados y no muestra la respuesta", () => {
    let d = run(withWords(), { type: "screen", mode: "duelo" }, { type: "duelo-sortear" }, { type: "duelo-start", index: 0 }, { type: "duelo-question" });
    const view = screenView(d);
    expect(JSON.stringify(view)).toContain("Capital");
    expect(JSON.stringify(view)).not.toContain("Bogotá");
    d = run(d, { type: "duelo-win", table: d.duelo.pairs[0].b! });
    expect(d.duelo.wins[String(d.duelo.pairs[0].b)]).toBe(1);
    expect(d.duelo.current).toBeNull();
  });

  it("marca el duelo de oro en el último duelo de la ronda 5", () => {
    let d = withWords();
    for (let i = 0; i < 5; i++) d = run(d, { type: "duelo-sortear" });
    for (let i = 0; i < 4; i++) d.duelo.pairs[i].winner = d.duelo.pairs[i].a;
    expect(isGoldDuel(d.duelo, 4)).toBe(true);
    expect(isGoldDuel(d.duelo, 3)).toBe(false);
  });
});

describe("general", () => {
  it("deshacer vuelve al estado anterior", () => {
    let d = run(withWords(), { type: "ah-start" }, { type: "ah-turn", table: 1 }, { type: "ah-letter", letter: "I" });
    d = run(d, { type: "undo" });
    expect(d.ahorcadito.guessed).toEqual([]);
    expect(d.ahorcadito.scores["1"]).toBe(0);
  });

  it("recargar la lista conserva lo ya usado", () => {
    let d = run(withWords(), { type: "ah-start" });
    d = run(d, { type: "words", mode: "ahorcadito", items: [{ text: "NIT", extra: "" }, { text: "IVA", extra: "Impuesto" }] });
    expect(d.words.ahorcadito[1].used).toBe(true);
    expect(d.ahorcadito.current).toBe(1);
    expect(d.ahorcadito.played).toEqual([1]);
  });

  it("parsea listas y valida", () => {
    expect(parseWordList("ahorcadito", "iva | impuesto\n\nrenta líquida").items).toEqual([
      { text: "IVA", extra: "impuesto" },
      { text: "RENTA LÍQUIDA", extra: "" },
    ]);
    expect(parseWordList("duelo", "¿Sin respuesta?").errors).toHaveLength(1);
    expect(parseWordList("ahorcadito", "IVA 19%").errors).toHaveLength(1);
  });

  it("normaliza filas viejas o vacías y ordena el ranking", () => {
    expect(normalizeLive(null).screen).toBe("espera");
    expect(normalizeLive({ screen: "duelo" }).duelo.wins["10"]).toBe(0);
    expect(ranking({ "3": 5, "7": 5, "1": 2 }).slice(0, 3).map((r) => r.table)).toEqual([3, 7, 1]);
  });

  it("reiniciar todo deja en cero y se puede devolver", () => {
    let d = run(withWords(), { type: "ah-start" }, { type: "ah-turn", table: 1 }, { type: "ah-letter", letter: "I" });
    d = run(d, { type: "reset-all" });
    expect(d.words.ahorcadito).toHaveLength(2); // las listas se conservan
    expect(d.words.ahorcadito.every((w) => !w.used)).toBe(true);
    expect(d.ahorcadito.current).toBeNull();
    expect(d.ahorcadito.scores["1"]).toBe(0);
    expect(d.undo).toHaveLength(1);
    d = run(d, { type: "undo" });
    expect(d.words.ahorcadito[0].used).toBe(true);
    expect(d.ahorcadito.scores["1"]).toBe(1);
  });
});

describe("volver a escoger equipos", () => {
  it("cambiar una mesa a mano la intercambia con su otro duelo", () => {
    let d = run(withWords(), { type: "frente-sortear" });
    const target = d.frente.duels[3].a;
    const old = d.frente.duels[0].b;
    d = run(d, { type: "frente-slot", index: 0, side: "b", table: target });
    expect(d.frente.duels[0].b).toBe(target);
    expect(d.frente.duels[3].a).toBe(old);
    const all = d.frente.duels.flatMap((x) => [x.a, x.b]).sort((a, b) => a! - b!);
    expect(all).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it("no deja cambiar un duelo empezado; cancelar y quitar ganador lo liberan", () => {
    let d = run(withWords(), { type: "frente-sortear" }, { type: "frente-start", index: 0 });
    expect(() => run(d, { type: "frente-slot", index: 0, side: "a", table: d.frente.duels[1].a })).toThrow(LiveError);
    d = run(d, { type: "frente-cancel" });
    expect(d.frente.current).toBeNull();
    d = run(d, { type: "frente-start", index: 0 }, { type: "frente-win", table: d.frente.duels[0].a });
    d = run(d, { type: "frente-unwin", index: 0 });
    expect(d.frente.duels[0].winner).toBeNull();
  });

  it("duelo: quitar ganador descuenta y re-sortear la ronda no avanza de ronda", () => {
    let d = run(withWords(), { type: "duelo-sortear" }, { type: "duelo-start", index: 0 });
    const w = d.duelo.pairs[0].a;
    d = run(d, { type: "duelo-win", table: w });
    expect(d.duelo.wins[w]).toBe(1);
    d = run(d, { type: "duelo-unwin", index: 0 });
    expect(d.duelo.wins[w]).toBe(0);
    d = run(d, { type: "duelo-start", index: 0 }, { type: "duelo-win", table: w }, { type: "duelo-resortear" });
    expect(d.duelo.round).toBe(1);
    expect(d.duelo.wins[w]).toBe(0);
    expect(d.duelo.pairs.every((p) => p.winner === null)).toBe(true);
    d = run(d, { type: "duelo-start", index: 1 }, { type: "duelo-cancel" });
    expect(d.duelo.current).toBeNull();
  });
});

describe("mesas que juegan y revelar palabra", () => {
  it("sin las mesas 3 y 5: 4 duelos, turnos y marcador solo con las que juegan", () => {
    let d = run(withWords(), { type: "tables", tables: [1, 2, 4, 6, 7, 8, 9, 10] });
    d = run(d, { type: "frente-sortear" });
    expect(d.frente.duels).toHaveLength(4);
    expect(d.frente.duels.flatMap((x) => [x.a, x.b])).not.toContain(3);
    d = run(d, { type: "duelo-sortear" });
    expect(d.duelo.pairs.flatMap((x) => [x.a, x.b]).sort((a, b) => a! - b!)).toEqual([1, 2, 4, 6, 7, 8, 9, 10]);
    expect(() => run(d, { type: "frente-slot", index: 0, side: "a", table: 5 })).toThrow(/no está jugando/);
    d = run(d, { type: "ah-start" });
    expect(() => run(d, { type: "ah-turn", table: 3 })).toThrow(/no está jugando/);
    d = run(d, { type: "ah-turn", table: 2 }, { type: "ah-pass" });
    expect(d.ahorcadito.nextStarter).toBe(4); // salta la 3
    const view = screenView({ ...d, screen: "ahorcadito" });
    if (view.mode !== "ahorcadito") throw new Error();
    expect(view.tables).toEqual([1, 2, 4, 6, 7, 8, 9, 10]);
    d = run(d, { type: "reset-all" });
    expect(d.tables).toEqual([1, 2, 4, 6, 7, 8, 9, 10]); // reiniciar no las devuelve
  });

  it("muestra la palabra de un duelo solo cuando el admin lo pide", () => {
    let d = run(withWords(), { type: "screen", mode: "frente" }, { type: "frente-sortear" }, { type: "frente-start", index: 0 });
    expect(() => run(d, { type: "frente-reveal", index: 0 })).toThrow(/ganador/);
    d = run(d, { type: "frente-win", table: d.frente.duels[0].a });
    let view = screenView(d);
    expect(JSON.stringify(view)).not.toContain("PALABRA");
    d = run(d, { type: "frente-reveal", index: 0 });
    view = screenView(d);
    if (view.mode !== "frente") throw new Error();
    expect(view.revealed?.word).toMatch(/^PALABRA/);
    d = run(d, { type: "frente-start", index: 1 });
    view = screenView(d);
    if (view.mode !== "frente") throw new Error();
    expect(view.revealed).toBeNull(); // al empezar el siguiente duelo se oculta
  });
});
