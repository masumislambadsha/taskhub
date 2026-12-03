import { NextRequest } from "next/server";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { authenticateApiKey } from "@/lib/api-keys";
import { clientIp } from "@/lib/audit";
import { connectDB } from "@/lib/db";
import { callTool, toolsFor } from "@/lib/mcp/tools";

export const dynamic = "force-dynamic";

/**
 * The TaskHub MCP server (Streamable HTTP, stateless). Authenticate with an API key as a Bearer token;
 * the key's scopes decide which tools are listed and callable. See docs/mcp.md.
 */
async function handle(req: NextRequest): Promise<Response> {
  await connectDB();
  const auth = await authenticateApiKey(req, null);
  if (!auth.ok) return auth.response;
  const ctx = auth.ctx;
  const meta = { ip: clientIp(req.headers), userAgent: req.headers.get("user-agent")?.slice(0, 300) };

  const server = new McpServer({ name: "taskhub", version: "1.0.0" });
  for (const tool of toolsFor(ctx.scopes)) {
    server.registerTool(
      tool.name,
      { title: tool.title, description: tool.description, inputSchema: tool.input, annotations: { readOnlyHint: !tool.writes, openWorldHint: false } },
      async (args: Record<string, unknown>) => {
        const out = await callTool(ctx, tool.name, args, meta);
        return out.error
          ? { isError: true, content: [{ type: "text" as const, text: out.error }] }
          : { content: [{ type: "text" as const, text: JSON.stringify(out.data, null, 2) }] };
      },
    );
  }

  // Stateless: one server and transport per request, no session to keep between instances.
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  return transport.handleRequest(req);
}

export const POST = handle;
export const GET = handle;
export const DELETE = handle;
