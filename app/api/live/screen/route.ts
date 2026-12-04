import { connection } from "next/server";
import { handleError, jsonError, jsonOk } from "@/lib/http";
import { LiveError } from "@/lib/live/engine";
import { getScreen } from "@/lib/live/server";

/** Público: lo que muestra el proyector. Nunca incluye palabras por adivinar ni respuestas. */
export async function GET() {
  await connection();
  try {
    return jsonOk(await getScreen());
  } catch (err) {
    if (err instanceof LiveError) return jsonError("live", err.message, 503);
    return handleError(err);
  }
}
