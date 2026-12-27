import { requireOwner } from "../../../../src/server/owner";
import { ensureReady } from "../../../../src/server/ready";
import { getChatThread, setChatBotPaused } from "../../../../src/server/chats";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const owner = await requireOwner(request);
  if (owner instanceof Response) return owner;
  await ensureReady();
  const { id } = await context.params;
  const thread = await getChatThread(id);
  if (!thread) return Response.json({ error: "Chat no encontrado" }, { status: 404 });
  return Response.json(thread, { headers: { "cache-control": "private, no-store" } });
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const owner = await requireOwner(request);
  if (owner instanceof Response) return owner;
  await ensureReady();
  const { id } = await context.params;
  const body = (await request.json()) as { botPaused?: boolean };
  if (typeof body.botPaused !== "boolean") {
    return Response.json({ error: "Indicá si el bot queda en pausa." }, { status: 400 });
  }
  const thread = await setChatBotPaused(id, body.botPaused);
  if (!thread) return Response.json({ error: "Chat no encontrado" }, { status: 404 });
  return Response.json(thread);
}
