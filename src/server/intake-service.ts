import { orderSummaryMessage } from "../domain/copy";
import { todayInArgentina } from "../domain/dates";
import { advanceIntake, startSnapshot } from "../domain/intake";
import type { ConversationChannel, OrderRecord, OrderSource } from "../domain/types";
import { syncOrderToGoogle } from "./google/sync";
import { newId } from "./ids";
import type { ChatMessage } from "../domain/types";
import {
  addMessage,
  createConversation,
  findLatestConversation,
  findOpenConversation,
  getConversation,
  insertOrder,
  listMessages,
  nextOrderCode,
  touchConversation,
  updateConversation,
} from "./store";

export interface IntakeTurnInput {
  phone: string;
  customerName: string | null;
  channel: ConversationChannel;
  text: string;
  mediaId: string | null;
  whatsappMessageId?: string | null;
  today?: string;
}

export interface IntakeTurnResult {
  conversationId: string;
  replies: string[];
  order: OrderRecord | null;
  messages: ChatMessage[];
}

function sourceFor(channel: ConversationChannel): OrderSource {
  return channel === "simulador" ? "simulador" : "whatsapp";
}

export async function handleIntakeTurn(input: IntakeTurnInput): Promise<IntakeTurnResult> {
  const today = input.today ?? todayInArgentina();
  const latest = await findLatestConversation(input.phone);
  if (latest?.botPaused) {
    const inboundBody = input.text.trim() || (input.mediaId ? "📷 Foto de ejemplo" : "");
    await addMessage({
      conversationId: latest.id,
      direction: "inbound",
      body: inboundBody,
      mediaId: input.mediaId,
      whatsappMessageId: input.whatsappMessageId ?? null,
    });
    await touchConversation(latest.id);
    return {
      conversationId: latest.id,
      replies: [],
      order: null,
      messages: await listMessages(latest.id),
    };
  }

  let conversation = await findOpenConversation(input.phone);
  if (!conversation) {
    const snapshot = startSnapshot();
    conversation = await createConversation({
      phone: input.phone,
      customerName: input.customerName,
      channel: input.channel,
      step: snapshot.step,
      brief: snapshot.brief,
    });
  }

  const inboundBody = input.text.trim() || (input.mediaId ? "📷 Foto de ejemplo" : "");
  await addMessage({
    conversationId: conversation.id,
    direction: "inbound",
    body: inboundBody,
    mediaId: input.mediaId,
    whatsappMessageId: input.whatsappMessageId ?? null,
  });

  const advanced = advanceIntake(
    {
      step: conversation.step,
      brief: conversation.brief,
      unclearDeadlineCount: conversation.unclearDeadlineCount,
    },
    {
      text: input.text,
      hasImage: Boolean(input.mediaId),
      mediaId: input.mediaId,
    },
    today,
  );

  let order: OrderRecord | null = null;
  const replies = [...advanced.replies];

  if (advanced.justCompleted) {
    const brief = advanced.brief;
    if (!brief.lane || !brief.service || !brief.description || !brief.specsRaw || !brief.urgency || !brief.requestedDate) {
      throw new Error("El ingreso se cerró sin brief completo");
    }
    const now = new Date().toISOString();
    order = {
      id: newId("ord"),
      code: await nextOrderCode(brief.lane),
      conversationId: conversation.id,
      customerName: input.customerName || conversation.customerName || "Cliente",
      customerPhone: input.phone,
      lane: brief.lane,
      service: brief.service,
      description: brief.description,
      dimensions: brief.dimensions ?? "",
      quantity: brief.quantity ?? "",
      material: brief.material ?? "",
      specsRaw: brief.specsRaw,
      urgency: brief.urgency,
      requestedDate: brief.requestedDate,
      deadlineRaw: brief.deadlineRaw ?? "",
      photoStatus: brief.photoStatus,
      photoMediaId: brief.photoMediaId,
      status: "nuevo",
      priorityOverride: null,
      dateOverride: null,
      workshopNotes: "",
      source: sourceFor(input.channel),
      createdAt: now,
      updatedAt: now,
    };
    await insertOrder(order);
    replies.push(orderSummaryMessage(order));
    await syncOrderToGoogle(order.id).catch(() => undefined);
  }

  for (const reply of replies) {
    await addMessage({
      conversationId: conversation.id,
      direction: "outbound",
      body: reply,
    });
  }

  await updateConversation(conversation.id, {
    step: advanced.step,
    brief: advanced.brief,
    open: advanced.step !== "completo",
    orderId: order?.id ?? conversation.orderId,
    unclearDeadlineCount: advanced.unclearDeadlineCount,
    customerName: input.customerName,
  });

  const fresh = await getConversation(conversation.id);
  return {
    conversationId: conversation.id,
    replies,
    order,
    messages: fresh ? await listMessages(fresh.id) : [],
  };
}

export async function getSimulatorThread(phone: string): Promise<{
  conversationId: string | null;
  messages: ChatMessage[];
  open: boolean;
}> {
  const conversation = await findOpenConversation(phone);
  if (!conversation) return { conversationId: null, messages: [], open: false };
  return {
    conversationId: conversation.id,
    messages: await listMessages(conversation.id),
    open: conversation.open,
  };
}
