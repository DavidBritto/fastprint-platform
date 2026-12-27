import { requireOwner } from "../../../../../src/server/owner";
import { ensureReady } from "../../../../../src/server/ready";
import { sendChatTemplate } from "../../../../../src/server/chats";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const owner = await requireOwner(request);
  if (owner instanceof Response) return owner;
  await ensureReady();
  const { id } = await context.params;
  const body = (await request.json()) as {
    customerName?: string;
    orderSummary?: string;
    statusLabel?: string;
  };
  const result = await sendChatTemplate(id, body);
  if (!result.ok) return Response.json({ error: result.error }, { status: result.status });
  return Response.json({ mode: result.mode, thread: result.thread });
}
