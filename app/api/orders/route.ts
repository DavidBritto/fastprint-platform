import { todayInArgentina } from "../../../src/domain/dates";
import { semaphoreFor } from "../../../src/domain/semaphore";
import { ensureLocalPreview } from "../../../src/server/google/sync";
import { requireOwner } from "../../../src/server/owner";
import { ensureReady } from "../../../src/server/ready";
import { listScoredOrders } from "../../../src/server/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const owner = await requireOwner(request);
  if (owner instanceof Response) return owner;
  await ensureReady();
  const today = todayInArgentina();
  const scored = await listScoredOrders(today);
  const orders = [];
  for (const order of scored) {
    const google = await ensureLocalPreview(order.id);
    orders.push({
      ...order,
      semaphore: semaphoreFor(order, today),
      demo: order.source === "muestra",
      links: {
        photo: google?.photoUrl || (order.photoMediaId ? `/api/media/${order.photoMediaId}` : null),
        photoKind: google?.photoUrl ? "drive" : order.photoMediaId ? "local" : "none",
        sheet: google?.docUrl || `/pedidos/${order.id}`,
        sheetKind: google?.docUrl ? "docs" : "local",
        calendar: google?.eventUrl || "/calendario",
        calendarKind: google?.eventUrl ? "calendar" : "local",
      },
    });
  }
  return Response.json({ today, orders }, { headers: { "cache-control": "private, no-store" } });
}
