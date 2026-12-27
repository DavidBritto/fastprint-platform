import { customerWindow, type CustomerWindow } from "../domain/chat-window";
import { emptyBrief, type ChatMessage, type Conversation, type OrderRecord } from "../domain/types";
import { STATUS_UPDATE_TEMPLATE, statusUpdateParams } from "../domain/whatsapp-template";
import {
  addMessage,
  createConversation,
  getConversation,
  getOrder,
  lastInboundAt,
  lastMessage,
  listConversations,
  listMessages,
  setConversationBotPaused,
  touchConversation,
} from "./store";
import { sendWhatsappTemplate, sendWhatsappText, whatsappLive } from "./whatsapp";

export type ChatListItem = {
  id: string;
  phone: string;
  customerName: string;
  lastPreview: string;
  lastAt: string;
  botPaused: boolean;
  window: CustomerWindow;
  orderId: string | null;
  orderCode: string | null;
};

export type ChatThread = {
  conversation: Conversation;
  messages: ChatMessage[];
  window: CustomerWindow;
  order: OrderRecord | null;
  template: {
    name: string;
    language: string;
    customerName: string;
    orderSummary: string;
    statusLabel: string;
  };
  live: boolean;
};

function displayName(conversation: Conversation, order: OrderRecord | null): string {
  return conversation.customerName?.trim() || order?.customerName || conversation.phone;
}

async function orderFor(conversation: Conversation): Promise<OrderRecord | null> {
  if (!conversation.orderId) return null;
  return getOrder(conversation.orderId);
}

function demoOnly(conversation: Conversation, order: OrderRecord | null): boolean {
  return conversation.channel === "simulador" || order?.source === "muestra" || !whatsappLive();
}

export async function listChatInbox(): Promise<ChatListItem[]> {
  const conversations = await listConversations();
  const items: ChatListItem[] = [];
  for (const conversation of conversations) {
    const [preview, inbound, order] = await Promise.all([
      lastMessage(conversation.id),
      lastInboundAt(conversation.id),
      orderFor(conversation),
    ]);
    items.push({
      id: conversation.id,
      phone: conversation.phone,
      customerName: displayName(conversation, order),
      lastPreview: preview?.body || "Sin mensajes",
      lastAt: preview?.createdAt ?? conversation.updatedAt,
      botPaused: conversation.botPaused,
      window: customerWindow(inbound),
      orderId: order?.id ?? conversation.orderId,
      orderCode: order?.code ?? null,
    });
  }
  return items.sort((a, b) => (a.lastAt < b.lastAt ? 1 : -1));
}

export async function getChatThread(id: string): Promise<ChatThread | null> {
  const conversation = await getConversation(id);
  if (!conversation) return null;
  const [messages, inbound, order] = await Promise.all([
    listMessages(id),
    lastInboundAt(id),
    orderFor(conversation),
  ]);
  const defaults = order
    ? statusUpdateParams(order)
    : {
        customerName: displayName(conversation, null),
        orderSummary: "Pedido del taller",
        statusLabel: "En revisión",
      };
  return {
    conversation,
    messages,
    window: customerWindow(inbound),
    order,
    template: {
      name: STATUS_UPDATE_TEMPLATE.name,
      language: STATUS_UPDATE_TEMPLATE.language,
      ...defaults,
    },
    live: !demoOnly(conversation, order),
  };
}

export async function setChatBotPaused(id: string, botPaused: boolean): Promise<ChatThread | null> {
  const updated = await setConversationBotPaused(id, botPaused);
  if (!updated) return null;
  return getChatThread(id);
}

export async function replyToChat(
  id: string,
  text: string,
): Promise<{ ok: true; mode: "enviado" | "simulacion"; thread: ChatThread } | { ok: false; status: number; error: string }> {
  const thread = await getChatThread(id);
  if (!thread) return { ok: false, status: 404, error: "Chat no encontrado" };
  const body = text.trim();
  if (!body) return { ok: false, status: 400, error: "Escribí un mensaje." };
  if (body.length > 1000) return { ok: false, status: 400, error: "El mensaje es demasiado largo." };
  if (!thread.window.active) {
    return { ok: false, status: 409, error: "Fuera de 24h · Requiere plantilla" };
  }

  let mode: "enviado" | "simulacion" = "simulacion";
  if (!demoOnly(thread.conversation, thread.order)) {
    const sent = await sendWhatsappText(thread.conversation.phone, body);
    if (sent === "error") return { ok: false, status: 502, error: "WhatsApp no pudo enviar el mensaje." };
    mode = sent;
  }

  await addMessage({ conversationId: id, direction: "outbound", body });
  await touchConversation(id);
  const fresh = await getChatThread(id);
  if (!fresh) return { ok: false, status: 404, error: "Chat no encontrado" };
  return { ok: true, mode, thread: fresh };
}

export async function sendChatTemplate(
  id: string,
  input: { customerName?: string; orderSummary?: string; statusLabel?: string },
): Promise<{ ok: true; mode: "enviado" | "simulacion"; thread: ChatThread } | { ok: false; status: number; error: string }> {
  const thread = await getChatThread(id);
  if (!thread) return { ok: false, status: 404, error: "Chat no encontrado" };

  const customerName = (input.customerName ?? thread.template.customerName).trim() || "Cliente";
  const orderSummary = (input.orderSummary ?? thread.template.orderSummary).trim() || "Pedido del taller";
  const statusLabel = (input.statusLabel ?? thread.template.statusLabel).trim() || "En revisión";

  let mode: "enviado" | "simulacion" = "simulacion";
  if (!demoOnly(thread.conversation, thread.order)) {
    const sent = await sendWhatsappTemplate(thread.conversation.phone, { customerName, orderSummary, statusLabel });
    if (sent === "error") return { ok: false, status: 502, error: "WhatsApp no pudo enviar la plantilla." };
    mode = sent;
  }

  await addMessage({
    conversationId: id,
    direction: "outbound",
    body: `Plantilla ${STATUS_UPDATE_TEMPLATE.name}: ${customerName} · ${orderSummary} · ${statusLabel}`,
  });
  await touchConversation(id);
  const fresh = await getChatThread(id);
  if (!fresh) return { ok: false, status: 404, error: "Chat no encontrado" };
  return { ok: true, mode, thread: fresh };
}

/** Opens or creates the conversation linked to an order so Semáforo can jump into Chats. */
export async function conversationForOrder(orderId: string): Promise<Conversation | null> {
  const order = await getOrder(orderId);
  if (!order) return null;
  if (order.conversationId) {
    const existing = await getConversation(order.conversationId);
    if (existing) return existing;
  }
  const created = await createConversation({
    phone: order.customerPhone,
    customerName: order.customerName,
    channel: order.source === "simulador" ? "simulador" : "whatsapp",
    step: "completo",
    brief: emptyBrief(),
  });
  const { sql } = await import("../lib/db");
  await sql("update conversations set open = false, order_id = $2 where id = $1", [created.id, order.id]);
  await sql("update orders set conversation_id = $2 where id = $1", [order.id, created.id]);
  return getConversation(created.id);
}
