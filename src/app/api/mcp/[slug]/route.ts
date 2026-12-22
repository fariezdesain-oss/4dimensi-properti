import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { NextResponse } from "next/server";
import { authenticateMcpRequest } from "@/lib/mcp-keys";
import { createPropertiMcpServer } from "@/lib/mcp-tools";
import { checkPublicRateLimit } from "@/lib/public-rate-limit";

export const dynamic = "force-dynamic";

async function handleMcpHttp(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const ipLimit = checkPublicRateLimit(request, {
    bucket: "mcp_ip_preauth",
    limit: 120,
    windowMs: 60_000,
  });
  if (!ipLimit.allowed) {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        error: {
          code: -32029,
          message: "Terlalu banyak permintaan MCP. Silakan coba lagi sebentar.",
        },
        id: null,
      },
      {
        status: 429,
        headers: { "Retry-After": String(ipLimit.retryAfterSec) },
      }
    );
  }

  const { slug } = await context.params;
  const authResult = await authenticateMcpRequest({
    slug,
    authorizationHeader: request.headers.get("authorization"),
  });

  if (!authResult.ok) {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        error: {
          code: authResult.status === 429 ? -32029 : -32001,
          message: authResult.error,
        },
        id: null,
      },
      { status: authResult.status }
    );
  }

  const server = createPropertiMcpServer({ ownerId: authResult.userId });
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });

  await server.connect(transport);
  try {
    return await transport.handleRequest(request);
  } finally {
    await server.close();
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  return handleMcpHttp(request, context);
}

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  return handleMcpHttp(request, context);
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  return handleMcpHttp(request, context);
}

