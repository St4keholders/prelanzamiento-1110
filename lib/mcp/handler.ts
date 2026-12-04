import "server-only";
import { timingSafeEqual } from "node:crypto";
import { createMcpHandler } from "mcp-handler";
import { MCP_INSTRUCTIONS, registerTools } from "@/lib/mcp/tools";

const mcp = createMcpHandler(registerTools, {
  serverInfo: { name: "panel-1110", version: "1.0.0" },
  instructions: MCP_INSTRUCTIONS,
});

/** Llave del MCP (variable MCP_TOKEN, mínimo 32 caracteres). Sin ella el MCP queda apagado. */
function expected(): string | null {
  const token = process.env.MCP_TOKEN?.trim();
  return token && token.length >= 32 ? token : null;
}

function same(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

function deny(status: number, message: string) {
  return Response.json(
    { jsonrpc: "2.0", error: { code: -32001, message }, id: null },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

/**
 * Llave en la URL (/api/mcp/<llave>, para Claude y ChatGPT, que no piden encabezados)
 * o en el encabezado Authorization: Bearer <llave> (/api/mcp).
 */
export async function handleMcp(request: Request, urlToken: string | null): Promise<Response> {
  const token = expected();
  if (!token) return deny(503, "El MCP está apagado: falta MCP_TOKEN en Vercel.");
  const header = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() ?? "";
  const given = urlToken ?? header;
  if (!given || !same(given, token)) return deny(401, "Llave del MCP no válida.");
  return mcp(request);
}
