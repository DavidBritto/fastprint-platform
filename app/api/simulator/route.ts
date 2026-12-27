import { requireOwner } from "../../../src/server/owner";
import { ensureReady } from "../../../src/server/ready";
import { getSimulatorThread, handleIntakeTurn } from "../../../src/server/intake-service";
import { saveMedia } from "../../../src/server/store";
import { readImageUpload } from "../../../src/server/uploads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEFAULT_PHONE = "5491100000000";

export async function GET(request: Request) {
  const owner = await requireOwner(request);
  if (owner instanceof Response) return owner;
  await ensureReady();
  const url = new URL(request.url);
  const phone = url.searchParams.get("phone")?.trim() || DEFAULT_PHONE;
  const thread = await getSimulatorThread(phone);
  return Response.json(thread, { headers: { "cache-control": "private, no-store" } });
}

export async function POST(request: Request) {
  const owner = await requireOwner(request);
  if (owner instanceof Response) return owner;
  await ensureReady();

  const form = await request.formData();
  const phone = String(form.get("phone") ?? DEFAULT_PHONE).trim() || DEFAULT_PHONE;
  const customerName = String(form.get("name") ?? "Cliente de prueba").trim() || "Cliente de prueba";
  const text = String(form.get("text") ?? "");
  const file = form.get("photo");

  let mediaId: string | null = null;
  if (file instanceof File && file.size > 0) {
    try {
      const image = await readImageUpload(file);
      mediaId = await saveMedia(image.mimeType, image.bytes);
    } catch (error) {
      const message = error instanceof Error ? error.message : "No se pudo leer la foto";
      return Response.json({ error: message }, { status: 400 });
    }
  }

  if (!text.trim() && !mediaId) {
    return Response.json({ error: "Escribí un mensaje o adjuntá una foto." }, { status: 400 });
  }

  const result = await handleIntakeTurn({
    phone,
    customerName,
    channel: "simulador",
    text,
    mediaId,
  });
  return Response.json(result);
}
