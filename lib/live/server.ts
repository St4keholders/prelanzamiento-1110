import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { LiveError, applyLive, normalizeLive, screenView } from "@/lib/live/engine";
import type { LiveAction, LiveData, ScreenPayload } from "@/lib/live/types";
import { supabaseAdmin } from "@/lib/supabase";

// live_event es más nueva que los tipos generados: cliente sin tipos.
function db(): SupabaseClient {
  return supabaseAdmin() as unknown as SupabaseClient;
}

// Solo en desarrollo (LIVE_MEMORY=1): estado en memoria para probar sin Supabase.
const memoryMode = process.env.NODE_ENV !== "production" && process.env.LIVE_MEMORY === "1";
const memory = { data: {} as unknown, version: 0 };

const MISSING_TABLE = "Falta crear la tabla del evento en Supabase (corre el SQL live_event).";

async function load(): Promise<{ data: LiveData; version: number }> {
  if (memoryMode) return { data: normalizeLive(memory.data), version: memory.version };
  const { data, error } = await db().from("live_event").select("data, version").eq("id", 1).maybeSingle();
  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") throw new LiveError(MISSING_TABLE);
    throw error;
  }
  if (!data) throw new LiveError(MISSING_TABLE);
  return { data: normalizeLive(data.data), version: data.version as number };
}

export async function getLive(): Promise<LiveData> {
  return (await load()).data;
}

export async function getScreen(): Promise<ScreenPayload> {
  const { data } = await load();
  return { view: screenView(data), timer: data.timer, serverNow: Date.now() };
}

/** Aplica la acción sobre el estado más reciente; si otro admin escribió en medio, reintenta. */
export async function runLive(action: LiveAction): Promise<LiveData> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const { data, version } = await load();
    const next = applyLive(data, action, { now: Date.now(), random: Math.random });
    if (memoryMode) {
      memory.data = next;
      memory.version = version + 1;
      return next;
    }
    const { data: saved, error } = await db()
      .from("live_event")
      .update({ data: next, version: version + 1, updated_at: new Date().toISOString() })
      .eq("id", 1)
      .eq("version", version)
      .select("version");
    if (error) throw error;
    if (saved && saved.length > 0) return next;
  }
  throw new LiveError("Otro admin está moviendo el juego al mismo tiempo. Intenta de nuevo.");
}
