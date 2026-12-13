import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { NextResponse } from "next/server";
import { authenticateMcpRequest } from "@/lib/mcp-keys";
import { createPropertiMcpServer } from "@/lib/mcp-tools";

export const dynamic = "force-dynamic";

async function handleMcpHttp(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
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

  const server = createPropertiMcpServer();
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

