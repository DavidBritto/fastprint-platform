import { beforeEach, describe, expect, it } from "vitest";
import { resetLocalDbForTests } from "../src/lib/db";
import { replyToChat, sendChatTemplate, setChatBotPaused } from "../src/server/chats";
import { handleIntakeTurn } from "../src/server/intake-service";
import { findLatestConversation, listMessages } from "../src/server/store";

describe("manual chat inbox", () => {
  beforeEach(async () => {
    process.env.VITEST = "true";
    process.env.PGLITE_MEMORY = "1";
    delete process.env.WHATSAPP_ACCESS_TOKEN;
    delete process.env.WHATSAPP_PHONE_NUMBER_ID;
    await resetLocalDbForTests();
  });

  it("stores a demo reply while the 24 hour window is open", async () => {
    const started = await handleIntakeTurn({
      phone: "5491100000088",
      customerName: "Marina",
      channel: "simulador",
      text: "Hola",
      mediaId: null,
      today: "2026-12-26",
    });
    const replied = await replyToChat(started.conversationId, "Dale, lo vemos ahora.");
    expect(replied.ok).toBe(true);
    if (!replied.ok) return;
    expect(replied.mode).toBe("simulacion");
    expect(replied.thread.messages.at(-1)?.body).toBe("Dale, lo vemos ahora.");
  });

  it("keeps the intake bot quiet while the chat is paused", async () => {
    const started = await handleIntakeTurn({
      phone: "5491100000077",
      customerName: "Pablo",
      channel: "simulador",
      text: "Hola",
      mediaId: null,
      today: "2026-12-26",
    });
    await setChatBotPaused(started.conversationId, true);
    const paused = await handleIntakeTurn({
      phone: "5491100000077",
      customerName: "Pablo",
      channel: "simulador",
      text: "Calcos, logo para el local",
      mediaId: null,
      today: "2026-12-26",
    });
    expect(paused.replies).toEqual([]);
    const conversation = await findLatestConversation("5491100000077");
    expect(conversation?.botPaused).toBe(true);
    expect(conversation?.step).toBe("tipo_y_descripcion");
    const messages = await listMessages(started.conversationId);
    expect(messages.at(-1)?.body).toBe("Calcos, logo para el local");
  });

  it("rejects free text outside the window and accepts the status template in demo mode", async () => {
    const started = await handleIntakeTurn({
      phone: "5491100000066",
      customerName: "Luz",
      channel: "simulador",
      text: "Hola",
      mediaId: null,
      today: "2026-12-26",
    });
    const { sql } = await import("../src/lib/db");
    await sql(
      `update messages set created_at = now() - interval '30 hours'
       where conversation_id = $1 and direction = 'inbound'`,
      [started.conversationId],
    );
    const blocked = await replyToChat(started.conversationId, "Hola de nuevo");
    expect(blocked.ok).toBe(false);
    if (blocked.ok) return;
    expect(blocked.status).toBe(409);

    const templated = await sendChatTemplate(started.conversationId, {
      customerName: "Luz",
      orderSummary: "CAL-1 · Calcos · Logo",
      statusLabel: "Listo",
    });
    expect(templated.ok).toBe(true);
    if (!templated.ok) return;
    expect(templated.mode).toBe("simulacion");
    expect(templated.thread.messages.at(-1)?.body).toContain("actualizacion_pedido_taller");
  });
});
