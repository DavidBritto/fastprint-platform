import { requireOwner } from "../../../../../src/server/owner";
import { ensureReady } from "../../../../../src/server/ready";
import { replyToChat } from "../../../../../src/server/chats";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const owner = await requireOwner(request);
  if (owner instanceof Response) return owner;
  await ensureReady();
  const { id } = await context.params;
  const body = (await request.json()) as { text?: string };
  const result = await replyToChat(id, body.text ?? "");
  if (!result.ok) return Response.json({ error: result.error }, { status: result.status });
  return Response.json({ mode: result.mode, thread: result.thread });
}
