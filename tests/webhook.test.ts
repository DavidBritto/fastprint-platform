import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { resetLocalDbForTests } from "../src/lib/db";
import { handleIntakeTurn } from "../src/server/intake-service";
import { listOrderRecords } from "../src/server/store";
import {
  authorizeWhatsappPost,
  processWhatsappPayload,
  verifyMetaSignature,
  verifyWebhookChallenge,
} from "../src/server/whatsapp";
import { syncOrderToGoogle } from "../src/server/google/sync";

describe("whatsapp webhook", () => {
  beforeEach(async () => {
    process.env.VITEST = "true";
    process.env.PGLITE_MEMORY = "1";
    delete process.env.WHATSAPP_ACCESS_TOKEN;
    delete process.env.WHATSAPP_PHONE_NUMBER_ID;
    delete process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
    await resetLocalDbForTests();
  });

  it("accepts the Meta verification challenge only with the expected token", async () => {
    process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN = "token-de-prueba";
    const ok = await verifyWebhookChallenge(
      new URL("https://taller.test/api/webhook/whatsapp?hub.mode=subscribe&hub.verify_token=token-de-prueba&hub.challenge=12345"),
    );
    const bad = await verifyWebhookChallenge(
      new URL("https://taller.test/api/webhook/whatsapp?hub.mode=subscribe&hub.verify_token=otro&hub.challenge=12345"),
    );
    expect(ok).toEqual({ ok: true, challenge: "12345" });
    expect(bad.ok).toBe(false);
  });

  it("verifies X-Hub-Signature-256", () => {
    const body = "{\"ok\":true}";
    const secret = "app-secret";
    const header = `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
    expect(verifyMetaSignature(body, header, secret)).toBe(true);
    expect(verifyMetaSignature(body, "sha256=deadbeef", secret)).toBe(false);
  });

  it("rejects unsigned webhook posts when the app is published and the secret is missing", () => {
    const previousId = process.env.CURSOR_APP_ID;
    const previousSecret = process.env.WHATSAPP_APP_SECRET;
    process.env.CURSOR_APP_ID = "app_publicada";
    delete process.env.WHATSAPP_APP_SECRET;
    expect(authorizeWhatsappPost("{\"ok\":true}", null)).toBe(false);

    process.env.WHATSAPP_APP_SECRET = "app-secret";
    const body = "{\"ok\":true}";
    const header = `sha256=${createHmac("sha256", "app-secret").update(body).digest("hex")}`;
    expect(authorizeWhatsappPost(body, header)).toBe(true);
    expect(authorizeWhatsappPost(body, "sha256=deadbeef")).toBe(false);

    if (previousId === undefined) delete process.env.CURSOR_APP_ID;
    else process.env.CURSOR_APP_ID = previousId;
    if (previousSecret === undefined) delete process.env.WHATSAPP_APP_SECRET;
    else process.env.WHATSAPP_APP_SECRET = previousSecret;
  });

  it("deduplicates the same WhatsApp message id", async () => {
    const payload = {
      entry: [
        {
          changes: [
            {
              value: {
                contacts: [{ wa_id: "5491199990000", profile: { name: "Ana" } }],
                messages: [{ from: "5491199990000", id: "wamid.1", type: "text", text: { body: "Hola" } }],
              },
            },
          ],
        },
      ],
    };
    const first = await processWhatsappPayload(payload);
    const second = await processWhatsappPayload(payload);
    expect(first.processed).toBe(1);
    expect(second.duplicates).toBe(1);
    expect(second.processed).toBe(0);
  });
});

describe("simulator intake and local Google fallback", () => {
  beforeEach(async () => {
    process.env.VITEST = "true";
    process.env.PGLITE_MEMORY = "1";
    delete process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
    delete process.env.GOOGLE_CLIENT_ID;
    await resetLocalDbForTests();
  });

  it("creates a real order and a local brief preview", async () => {
    const phone = "5491100000042";
    await handleIntakeTurn({
      phone,
      customerName: "Prueba",
      channel: "simulador",
      text: "Calcomanías, stickers para el local",
      mediaId: null,
      today: "2026-12-26",
    });
    await handleIntakeTurn({
      phone,
      customerName: "Prueba",
      channel: "simulador",
      text: "6 cm, 50 unidades, vinilo mate",
      mediaId: null,
      today: "2026-12-26",
    });
    await handleIntakeTurn({
      phone,
      customerName: "Prueba",
      channel: "simulador",
      text: "Flexible",
      mediaId: null,
      today: "2026-12-26",
    });
    const done = await handleIntakeTurn({
      phone,
      customerName: "Prueba",
      channel: "simulador",
      text: "La mando después",
      mediaId: null,
      today: "2026-12-26",
    });
    expect(done.order?.code).toMatch(/^CAL-/);
    expect(done.order?.photoStatus).toBe("falta_foto");
    const orders = await listOrderRecords();
    expect(orders).toHaveLength(1);
    const google = await syncOrderToGoogle(done.order!.id);
    expect(google.mode).toBe("local");
    expect(google.status).toBe("sincronizado");
    expect(google.briefPreview).toContain("Semáforo:");
    expect(google.briefPreview).toContain(done.order!.code);
  });
});
