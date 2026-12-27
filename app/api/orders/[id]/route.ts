import { todayInArgentina } from "../../../../src/domain/dates";
import { scoreOrder } from "../../../../src/domain/priority";
import { semaphoreFor } from "../../../../src/domain/semaphore";
import { isOrderStatus, isPriorityBand } from "../../../../src/domain/types";
import { ensureLocalPreview, syncOrderToGoogle } from "../../../../src/server/google/sync";
import { requireOwner } from "../../../../src/server/owner";
import { ensureReady } from "../../../../src/server/ready";
import { getOrder, listMessages, updateOrder } from "../../../../src/server/store";
import { sendOrderStatusUpdate } from "../../../../src/server/whatsapp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const owner = await requireOwner(request);
  if (owner instanceof Response) return owner;
  await ensureReady();
  const { id } = await context.params;
  const order = await getOrder(id);
  if (!order) return Response.json({ error: "Pedido no encontrado" }, { status: 404 });
  const today = todayInArgentina();
  const scored = scoreOrder(order, today);
  const messages = order.conversationId ? await listMessages(order.conversationId) : [];
  const google = await ensureLocalPreview(order.id);
  return Response.json(
    {
      order: {
        ...scored,
        semaphore: semaphoreFor(scored, today),
        demo: order.source === "muestra",
        links: {
          photo: google?.photoUrl || (order.photoMediaId ? `/api/media/${order.photoMediaId}` : null),
          photoKind: google?.photoUrl ? "drive" : order.photoMediaId ? "local" : "none",
          sheet: google?.docUrl || `/pedidos/${order.id}`,
          sheetKind: google?.docUrl ? "docs" : "local",
          calendar: google?.eventUrl || "/calendario",
          calendarKind: google?.eventUrl ? "calendar" : "local",
        },
      },
      messages,
      google,
    },
    { headers: { "cache-control": "private, no-store" } },
  );
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const owner = await requireOwner(request);
  if (owner instanceof Response) return owner;
  await ensureReady();
  const { id } = await context.params;
  const body = (await request.json()) as {
    status?: string;
    priorityOverride?: string | null;
    dateOverride?: string | null;
    workshopNotes?: string;
  };

  if (body.status !== undefined && !isOrderStatus(body.status)) {
    return Response.json({ error: "Estado inválido" }, { status: 400 });
  }
  if (body.priorityOverride !== undefined && body.priorityOverride !== null && !isPriorityBand(body.priorityOverride)) {
    return Response.json({ error: "Prioridad inválida" }, { status: 400 });
  }
  if (body.dateOverride !== undefined && body.dateOverride !== null && !/^\d{4}-\d{2}-\d{2}$/.test(body.dateOverride)) {
    return Response.json({ error: "Fecha inválida" }, { status: 400 });
  }
  if (body.workshopNotes !== undefined && body.workshopNotes.length > 2000) {
    return Response.json({ error: "La nota es demasiado larga" }, { status: 400 });
  }

  const previous = await getOrder(id);
  const updated = await updateOrder(id, {
    status: body.status && isOrderStatus(body.status) ? body.status : undefined,
    priorityOverride:
      body.priorityOverride === undefined
        ? undefined
        : body.priorityOverride === null
          ? null
          : isPriorityBand(body.priorityOverride)
            ? body.priorityOverride
            : undefined,
    dateOverride: body.dateOverride === undefined ? undefined : body.dateOverride,
    workshopNotes: body.workshopNotes,
  });
  if (!updated) return Response.json({ error: "Pedido no encontrado" }, { status: 404 });
  const notice =
    previous && body.status && previous.status !== updated.status
      ? await sendOrderStatusUpdate(updated)
      : "omitido";
  const google = await syncOrderToGoogle(updated.id);
  const today = todayInArgentina();
  const scored = scoreOrder(updated, today);
  return Response.json({ order: { ...scored, semaphore: semaphoreFor(scored, today) }, google, notice });
}
