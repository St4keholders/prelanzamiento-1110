import { handleMcp } from "@/lib/mcp/handler";

export const maxDuration = 60;

async function handler(request: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  return handleMcp(request, token);
}

export { handler as GET, handler as POST, handler as DELETE };
