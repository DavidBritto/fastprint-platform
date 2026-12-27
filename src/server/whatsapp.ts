import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { STATUS_UPDATE_TEMPLATE, statusUpdateParams } from "../domain/whatsapp-template";
import type { OrderRecord } from "../domain/types";
import { handleIntakeTurn } from "./intake-service";
import { claimWhatsappMessage, getKv, saveMedia, setKv } from "./store";

const GRAPH = "https://graph.facebook.com/v21.0";

export function whatsappStatus() {
  return {
    accessToken: Boolean(process.env.WHATSAPP_ACCESS_TOKEN?.trim()),
    phoneNumberId: Boolean(process.env.WHATSAPP_PHONE_NUMBER_ID?.trim()),
    appSecret: Boolean(process.env.WHATSAPP_APP_SECRET?.trim()),
    verifyToken: Boolean(process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN?.trim()),
  };
}

export function whatsappLive(): boolean {
  const status = whatsappStatus();
  return status.accessToken && status.phoneNumberId;
}

/** Production uses the bound secret. Local preview persists a generated token. */
export async function resolveVerifyToken(): Promise<string | null> {
  const fromEnv = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN?.trim();
  if (fromEnv) return fromEnv;
  if ((process.env.CURSOR_APP_ID?.trim() ?? "") !== "") return null;
  const existing = await getKv("local_whatsapp_verify_token");
  if (existing) return existing;
  const generated = randomBytes(24).toString("hex");
  await setKv("local_whatsapp_verify_token", generated);
  return generated;
}

export function isPublishedApp(): boolean {
  return (process.env.CURSOR_APP_ID?.trim() ?? "") !== "";
}

/**
 * Published apps must verify Meta's signature.
 * Local preview may accept unsigned posts only while the app secret is unset,
 * so the workshop can try the webhook before connecting WhatsApp.
 */
export function authorizeWhatsappPost(rawBody: string, signatureHeader: string | null): boolean {
  const secret = process.env.WHATSAPP_APP_SECRET?.trim() ?? "";
  if (!secret) return !isPublishedApp();
  return verifyMetaSignature(rawBody, signatureHeader, secret);
}

export function verifyMetaSignature(rawBody: string, header: string | null, secret: string): boolean {
  if (!header || !header.startsWith("sha256=")) return false;
  const given = header.slice("sha256=".length);
  const expected = createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
  const a = Buffer.from(given, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function verifyWebhookChallenge(url: URL): Promise<{ ok: true; challenge: string } | { ok: false }> {
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");
  const expected = await resolveVerifyToken();
  if (mode === "subscribe" && expected && token === expected && challenge) {
    return { ok: true, challenge };
  }
  return { ok: false };
}

type WhatsappMessage = {
  from?: string;
  id?: string;
  type?: string;
  text?: { body?: string };
  image?: { id?: string; mime_type?: string; caption?: string };
};

type WhatsappPayload = {
  entry?: Array<{
    changes?: Array<{
      value?: {
        contacts?: Array<{ profile?: { name?: string }; wa_id?: string }>;
        messages?: WhatsappMessage[];
      };
    }>;
  }>;
};

function allowedMediaHost(hostname: string): boolean {
  return (
    hostname === "graph.facebook.com" ||
    hostname.endsWith(".facebook.com") ||
    hostname.endsWith(".fbcdn.net") ||
    hostname.endsWith(".fbsbx.com") ||
    hostname.endsWith(".whatsapp.net")
  );
}

async function downloadWhatsappMedia(mediaId: string): Promise<{ mimeType: string; bytes: Uint8Array } | null> {
  const token = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  if (!token) return null;
  const metaResponse = await fetch(`${GRAPH}/${encodeURIComponent(mediaId)}`, {
    headers: { authorization: `Bearer ${token}` },
  });
  if (!metaResponse.ok) return null;
  const meta = (await metaResponse.json()) as { url?: string; mime_type?: string };
  if (!meta.url) return null;
  const mediaUrl = new URL(meta.url);
  if (mediaUrl.protocol !== "https:" || !allowedMediaHost(mediaUrl.hostname)) return null;
  const fileResponse = await fetch(mediaUrl, { headers: { authorization: `Bearer ${token}` } });
  if (!fileResponse.ok) return null;
  const bytes = new Uint8Array(await fileResponse.arrayBuffer());
  if (bytes.byteLength === 0 || bytes.byteLength > 5_000_000) return null;
  return { mimeType: meta.mime_type || "image/jpeg", bytes };
}

export async function sendOrderStatusUpdate(order: OrderRecord): Promise<"enviado" | "simulacion" | "omitido"> {
  if (order.source !== "whatsapp") return "omitido";
  const token = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  if (!token || !phoneNumberId) return "simulacion";
  const params = statusUpdateParams(order);
  const response = await fetch(`${GRAPH}/${encodeURIComponent(phoneNumberId)}/messages`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: order.customerPhone,
      type: "template",
      template: {
        name: STATUS_UPDATE_TEMPLATE.name,
        language: { code: STATUS_UPDATE_TEMPLATE.language },
        components: [
          {
            type: "body",
            parameters: [
              { type: "text", text: params.customerName },
              { type: "text", text: params.orderSummary },
              { type: "text", text: params.statusLabel },
            ],
          },
        ],
      },
    }),
  });
  if (!response.ok) return "omitido";
  return "enviado";
}

export async function sendWhatsappText(to: string, body: string): Promise<"enviado" | "simulacion" | "error"> {
  const token = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  if (!token || !phoneNumberId) return "simulacion";
  const response = await fetch(`${GRAPH}/${encodeURIComponent(phoneNumberId)}/messages`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to,
      type: "text",
      text: { body },
    }),
  });
  return response.ok ? "enviado" : "error";
}

export async function sendWhatsappTemplate(
  to: string,
  params: { customerName: string; orderSummary: string; statusLabel: string },
): Promise<"enviado" | "simulacion" | "error"> {
  const token = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  if (!token || !phoneNumberId) return "simulacion";
  const response = await fetch(`${GRAPH}/${encodeURIComponent(phoneNumberId)}/messages`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to,
      type: "template",
      template: {
        name: STATUS_UPDATE_TEMPLATE.name,
        language: { code: STATUS_UPDATE_TEMPLATE.language },
        components: [
          {
            type: "body",
            parameters: [
              { type: "text", text: params.customerName },
              { type: "text", text: params.orderSummary },
              { type: "text", text: params.statusLabel },
            ],
          },
        ],
      },
    }),
  });
  return response.ok ? "enviado" : "error";
}

export async function processWhatsappPayload(payload: WhatsappPayload): Promise<{
  processed: number;
  duplicates: number;
}> {
  let processed = 0;
  let duplicates = 0;
  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const value = change.value;
      const contacts = value?.contacts ?? [];
      for (const message of value?.messages ?? []) {
        if (!message.id || !message.from) continue;
        const claimed = await claimWhatsappMessage(message.id);
        if (!claimed) {
          duplicates += 1;
          continue;
        }
        const contact = contacts.find((item) => item.wa_id === message.from);
        let mediaId: string | null = null;
        let text = message.text?.body ?? message.image?.caption ?? "";
        if (message.type === "image" && message.image?.id) {
          const downloaded = await downloadWhatsappMedia(message.image.id);
          if (downloaded) {
            mediaId = await saveMedia(downloaded.mimeType, downloaded.bytes);
          } else {
            text = text || "Mandé una foto, pero no pude bajarla todavía.";
          }
        }
        const result = await handleIntakeTurn({
          phone: message.from,
          customerName: contact?.profile?.name ?? null,
          channel: "whatsapp",
          text,
          mediaId,
          whatsappMessageId: message.id,
        });
        for (const reply of result.replies) {
          await sendWhatsappText(message.from, reply);
        }
        processed += 1;
      }
    }
  }
  return { processed, duplicates };
}
