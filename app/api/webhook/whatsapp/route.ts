import { ensureReady } from "../../../../src/server/ready";
import {
  authorizeWhatsappPost,
  processWhatsappPayload,
  verifyWebhookChallenge,
} from "../../../../src/server/whatsapp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  await ensureReady();
  const result = await verifyWebhookChallenge(new URL(request.url));
  if (!result.ok) return new Response("Token de verificación inválido", { status: 403 });
  return new Response(result.challenge, { status: 200, headers: { "content-type": "text/plain" } });
}

export async function POST(request: Request) {
  await ensureReady();
  const rawBody = await request.text();
  if (rawBody.length > 1_000_000) return new Response("Payload demasiado grande", { status: 413 });

  if (!authorizeWhatsappPost(rawBody, request.headers.get("x-hub-signature-256"))) {
    return new Response("Firma inválida", { status: 401 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return new Response("JSON inválido", { status: 400 });
  }

  await processWhatsappPayload(payload as Parameters<typeof processWhatsappPayload>[0]);
  return Response.json({ ok: true });
}
