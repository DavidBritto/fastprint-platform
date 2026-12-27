import { requireOwner } from "../../../src/server/owner";
import { ensureReady } from "../../../src/server/ready";
import { conversationForOrder, listChatInbox } from "../../../src/server/chats";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const owner = await requireOwner(request);
  if (owner instanceof Response) return owner;
  await ensureReady();
  const url = new URL(request.url);
  const orderId = url.searchParams.get("order")?.trim();
  if (orderId) {
    const conversation = await conversationForOrder(orderId);
    if (!conversation) return Response.json({ error: "Pedido no encontrado" }, { status: 404 });
    return Response.json({ conversationId: conversation.id }, { headers: { "cache-control": "private, no-store" } });
  }
  const chats = await listChatInbox();
  return Response.json({ chats }, { headers: { "cache-control": "private, no-store" } });
}
