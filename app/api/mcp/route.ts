import { handleMcp } from "@/lib/mcp/handler";

export const maxDuration = 60;

function handler(request: Request) {
  return handleMcp(request, null);
}

export { handler as GET, handler as POST, handler as DELETE };
