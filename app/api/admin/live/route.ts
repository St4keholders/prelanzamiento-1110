import { handleError, jsonError, jsonOk, readJson } from "@/lib/http";
import { LiveError } from "@/lib/live/engine";
import { liveActionSchema } from "@/lib/live/schema";
import { getLive, runLive } from "@/lib/live/server";
import type { LiveAction } from "@/lib/live/types";
import { isAdmin } from "@/lib/session";
import { firstIssue } from "@/lib/validation";

function liveError(err: unknown) {
  if (err instanceof LiveError) return jsonError("live", err.message, 409);
  return handleError(err);
}

export async function GET() {
  if (!(await isAdmin())) return jsonError("unauthorized", "Inicia sesión como administrador.", 401);
  try {
    return jsonOk({ data: await getLive(), serverNow: Date.now() });
  } catch (err) {
    return liveError(err);
  }
}

export async function POST(request: Request) {
  if (!(await isAdmin())) return jsonError("unauthorized", "Inicia sesión como administrador.", 401);
  const parsed = liveActionSchema.safeParse(await readJson(request));
  if (!parsed.success) return jsonError("invalid", firstIssue(parsed.error), 400);
  try {
    const data = await runLive(parsed.data as LiveAction);
    return jsonOk({ data, serverNow: Date.now() });
  } catch (err) {
    return liveError(err);
  }
}
