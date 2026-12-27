import { syncOrderToGoogle } from "../../../../../src/server/google/sync";
import { requireOwner } from "../../../../../src/server/owner";
import { ensureReady } from "../../../../../src/server/ready";
import { getOrder } from "../../../../../src/server/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const owner = await requireOwner(request);
  if (owner instanceof Response) return owner;
  await ensureReady();
  const { id } = await context.params;
  const order = await getOrder(id);
  if (!order) return Response.json({ error: "Pedido no encontrado" }, { status: 404 });
  const google = await syncOrderToGoogle(id);
  return Response.json({ google });
}
