import { requireOwner } from "../../../../src/server/owner";
import { ensureReady } from "../../../../src/server/ready";
import { getMedia } from "../../../../src/server/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const owner = await requireOwner(request);
  if (owner instanceof Response) return owner;
  await ensureReady();
  const { id } = await context.params;
  if (!/^media_[0-9a-f-]{36}$/i.test(id)) return new Response("No encontrado", { status: 404 });
  const media = await getMedia(id);
  if (!media) return new Response("No encontrado", { status: 404 });
  return new Response(Buffer.from(media.bytes), {
    headers: {
      "content-type": media.mimeType,
      "cache-control": "private, no-store",
    },
  });
}
