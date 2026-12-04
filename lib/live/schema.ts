import { z } from "zod";
import { LIVE_MODES, WORD_MODES } from "@/lib/live/types";

const table = z.number().int().min(1).max(50);
const item = z.object({ text: z.string().trim().min(1).max(200), extra: z.string().trim().max(200).default("") });

export const liveActionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("screen"), mode: z.enum(LIVE_MODES) }),
  z.object({ type: z.literal("timer"), seconds: z.number().int().min(1).max(3600) }),
  z.object({ type: z.literal("timer-stop") }),
  z.object({ type: z.literal("words"), mode: z.enum(WORD_MODES), items: z.array(item).max(200) }),
  z.object({ type: z.literal("word-used"), mode: z.enum(WORD_MODES), id: z.string().min(1).max(40), used: z.boolean() }),
  z.object({ type: z.literal("reset"), mode: z.enum(WORD_MODES) }),
  z.object({ type: z.literal("undo") }),
  z.object({ type: z.literal("reset-all") }),
  z.object({ type: z.literal("frente-sortear") }),
  z.object({ type: z.literal("frente-start"), index: z.number().int().min(0).max(50) }),
  z.object({ type: z.literal("frente-turn"), side: z.enum(["a", "b"]) }),
  z.object({ type: z.literal("frente-miss") }),
  z.object({ type: z.literal("frente-word"), table: table.optional() }),
  z.object({ type: z.literal("frente-win"), table }),
  z.object({ type: z.literal("frente-cancel") }),
  z.object({ type: z.literal("frente-unwin"), index: z.number().int().min(0).max(50) }),
  z.object({ type: z.literal("frente-slot"), index: z.number().int().min(0).max(50), side: z.enum(["a", "b"]), table }),
  z.object({ type: z.literal("frente-final") }),
  z.object({ type: z.literal("frente-duelos") }),
  z.object({ type: z.literal("frente-place"), table }),
  z.object({ type: z.literal("frente-unplace") }),
  z.object({ type: z.literal("ah-start"), index: z.number().int().min(0).max(200).optional() }),
  z.object({ type: z.literal("ah-letter"), letter: z.string().min(1).max(2) }),
  z.object({ type: z.literal("ah-guess"), correct: z.boolean() }),
  z.object({ type: z.literal("ah-pass") }),
  z.object({ type: z.literal("ah-score"), table, delta: z.number().int().min(-20).max(20) }),
  z.object({ type: z.literal("duelo-sortear") }),
  z.object({ type: z.literal("duelo-start"), index: z.number().int().min(0).max(50) }),
  z.object({ type: z.literal("duelo-question") }),
  z.object({ type: z.literal("duelo-win"), table }),
  z.object({ type: z.literal("duelo-cancel") }),
  z.object({ type: z.literal("duelo-unwin"), index: z.number().int().min(0).max(50) }),
  z.object({ type: z.literal("duelo-slot"), index: z.number().int().min(0).max(50), side: z.enum(["a", "b"]), table }),
  z.object({ type: z.literal("duelo-resortear") }),
  z.object({ type: z.literal("duelo-score"), table, delta: z.number().int().min(-5).max(5) }),
  z.object({ type: z.literal("tingo-word") }),
]);
