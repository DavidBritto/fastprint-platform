import { sql } from "../lib/db";
import { todayInArgentina } from "../domain/dates";
import { sortOrders } from "../domain/priority";
import { semaphoreFor } from "../domain/semaphore";
import type {
  ChatMessage,
  Conversation,
  ConversationChannel,
  IntakeBrief,
  IntakeStep,
  MediaAsset,
  OrderRecord,
  OrderStatus,
  PriorityBand,
  ScoredOrder,
} from "../domain/types";
import {
  isIntakeStep,
  isOrderStatus,
  isPriorityBand,
  isUrgencyLevel,
  isWorkLane,
  isWorkshopService,
} from "../domain/types";
import { newId } from "./ids";

type ConversationRow = {
  id: string;
  phone: string;
  customer_name: string | null;
  channel: string;
  step: string;
  brief: IntakeBrief | string;
  open: boolean;
  order_id: string | null;
  unclear_deadline_count: number;
  bot_paused: boolean;
  created_at: Date | string;
  updated_at: Date | string;
};

type MessageRow = {
  id: string;
  conversation_id: string;
  direction: string;
  body: string;
  media_id: string | null;
  whatsapp_message_id: string | null;
  created_at: Date | string;
};

type OrderRow = {
  id: string;
  code: string;
  conversation_id: string | null;
  customer_name: string;
  customer_phone: string;
  lane: string;
  service: string;
  description: string;
  dimensions: string;
  quantity: string;
  material: string;
  specs_raw: string;
  urgency: string;
  requested_date: Date | string;
  deadline_raw: string;
  photo_status: string;
  photo_media_id: string | null;
  status: string;
  priority_override: string | null;
  date_override: Date | string | null;
  workshop_notes: string;
  source: string;
  created_at: Date | string;
  updated_at: Date | string;
};

export type GoogleSyncRecord = {
  orderId: string;
  mode: "local" | "google";
  status: "pendiente" | "sincronizado" | "error";
  folderId: string | null;
  folderUrl: string | null;
  photoFileId: string | null;
  photoUrl: string | null;
  docId: string | null;
  docUrl: string | null;
  eventId: string | null;
  eventUrl: string | null;
  briefPreview: string;
  lastError: string | null;
  syncedAt: string | null;
};

function iso(value: Date | string): string {
  if (value instanceof Date) return value.toISOString();
  return new Date(value).toISOString();
}

function isoDate(value: Date | string): string {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

function parseBrief(value: IntakeBrief | string): IntakeBrief {
  if (typeof value === "string") return JSON.parse(value) as IntakeBrief;
  return value;
}

function mapConversation(row: ConversationRow): Conversation {
  if (!isIntakeStep(row.step)) throw new Error(`Paso de ingreso inválido: ${row.step}`);
  if (row.channel !== "whatsapp" && row.channel !== "simulador") {
    throw new Error(`Canal inválido: ${row.channel}`);
  }
  return {
    id: row.id,
    phone: row.phone,
    customerName: row.customer_name,
    channel: row.channel,
    step: row.step,
    brief: parseBrief(row.brief),
    open: row.open,
    orderId: row.order_id,
    unclearDeadlineCount: row.unclear_deadline_count,
    botPaused: Boolean(row.bot_paused),
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

function mapMessage(row: MessageRow): ChatMessage {
  if (row.direction !== "inbound" && row.direction !== "outbound") {
    throw new Error(`Dirección inválida: ${row.direction}`);
  }
  return {
    id: row.id,
    conversationId: row.conversation_id,
    direction: row.direction,
    body: row.body,
    mediaId: row.media_id,
    whatsappMessageId: row.whatsapp_message_id,
    createdAt: iso(row.created_at),
  };
}

function mapOrder(row: OrderRow): OrderRecord {
  if (!isWorkLane(row.lane)) throw new Error(`Rubro inválido: ${row.lane}`);
  if (!isWorkshopService(row.service)) throw new Error(`Servicio inválido: ${row.service}`);
  if (!isUrgencyLevel(row.urgency)) throw new Error(`Urgencia inválida: ${row.urgency}`);
  if (!isOrderStatus(row.status)) throw new Error(`Estado inválido: ${row.status}`);
  if (row.photo_status !== "pendiente" && row.photo_status !== "adjunta" && row.photo_status !== "falta_foto") {
    throw new Error(`Estado de foto inválido: ${row.photo_status}`);
  }
  if (row.source !== "whatsapp" && row.source !== "simulador" && row.source !== "muestra") {
    throw new Error(`Origen inválido: ${row.source}`);
  }
  const override = row.priority_override;
  if (override !== null && !isPriorityBand(override)) {
    throw new Error(`Prioridad inválida: ${override}`);
  }
  return {
    id: row.id,
    code: row.code,
    conversationId: row.conversation_id,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    lane: row.lane,
    service: row.service,
    description: row.description,
    dimensions: row.dimensions,
    quantity: row.quantity,
    material: row.material,
    specsRaw: row.specs_raw,
    urgency: row.urgency,
    requestedDate: isoDate(row.requested_date),
    deadlineRaw: row.deadline_raw,
    photoStatus: row.photo_status,
    photoMediaId: row.photo_media_id,
    status: row.status,
    priorityOverride: override,
    dateOverride: row.date_override ? isoDate(row.date_override) : null,
    workshopNotes: row.workshop_notes,
    source: row.source,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

export async function getKv(key: string): Promise<string | null> {
  const rows = await sql<{ value: string }>("select value from app_kv where key = $1", [key]);
  return rows[0]?.value ?? null;
}

export async function setKv(key: string, value: string): Promise<void> {
  await sql(
    `insert into app_kv (key, value) values ($1, $2)
     on conflict (key) do update set value = excluded.value`,
    [key, value],
  );
}

export async function saveMedia(mimeType: string, bytes: Uint8Array): Promise<string> {
  const id = newId("media");
  await sql("insert into media (id, mime_type, bytes_base64) values ($1, $2, $3)", [
    id,
    mimeType,
    Buffer.from(bytes).toString("base64"),
  ]);
  return id;
}

export async function getMedia(id: string): Promise<MediaAsset | null> {
  const rows = await sql<{ id: string; mime_type: string; bytes_base64: string; created_at: Date | string }>(
    "select id, mime_type, bytes_base64, created_at from media where id = $1",
    [id],
  );
  const row = rows[0];
  if (!row) return null;
  return {
    id: row.id,
    mimeType: row.mime_type,
    bytes: Uint8Array.from(Buffer.from(row.bytes_base64, "base64")),
    createdAt: iso(row.created_at),
  };
}

export async function findOpenConversation(phone: string): Promise<Conversation | null> {
  const rows = await sql<ConversationRow>(
    "select * from conversations where phone = $1 and open = true order by updated_at desc limit 1",
    [phone],
  );
  return rows[0] ? mapConversation(rows[0]) : null;
}

export async function findLatestConversation(phone: string): Promise<Conversation | null> {
  const rows = await sql<ConversationRow>(
    "select * from conversations where phone = $1 order by updated_at desc limit 1",
    [phone],
  );
  return rows[0] ? mapConversation(rows[0]) : null;
}

export async function listConversations(): Promise<Conversation[]> {
  const rows = await sql<ConversationRow>("select * from conversations order by updated_at desc");
  return rows.map(mapConversation);
}

export async function setConversationBotPaused(id: string, botPaused: boolean): Promise<Conversation | null> {
  await sql("update conversations set bot_paused = $2, updated_at = now() where id = $1", [id, botPaused]);
  return getConversation(id);
}

export async function touchConversation(id: string): Promise<void> {
  await sql("update conversations set updated_at = now() where id = $1", [id]);
}

export async function lastInboundAt(conversationId: string): Promise<string | null> {
  const rows = await sql<{ created_at: Date | string }>(
    `select created_at from messages
     where conversation_id = $1 and direction = 'inbound'
     order by created_at desc, id desc
     limit 1`,
    [conversationId],
  );
  return rows[0] ? iso(rows[0].created_at) : null;
}

export async function lastMessage(conversationId: string): Promise<ChatMessage | null> {
  const rows = await sql<MessageRow>(
    "select * from messages where conversation_id = $1 order by created_at desc, id desc limit 1",
    [conversationId],
  );
  return rows[0] ? mapMessage(rows[0]) : null;
}

export async function getConversation(id: string): Promise<Conversation | null> {
  const rows = await sql<ConversationRow>("select * from conversations where id = $1", [id]);
  return rows[0] ? mapConversation(rows[0]) : null;
}

export async function createConversation(input: {
  phone: string;
  customerName: string | null;
  channel: ConversationChannel;
  step: IntakeStep;
  brief: IntakeBrief;
}): Promise<Conversation> {
  const id = newId("conv");
  await sql(
    `insert into conversations (id, phone, customer_name, channel, step, brief, open, unclear_deadline_count)
     values ($1, $2, $3, $4, $5, $6::jsonb, true, 0)`,
    [id, input.phone, input.customerName, input.channel, input.step, JSON.stringify(input.brief)],
  );
  const created = await getConversation(id);
  if (!created) throw new Error("No se pudo crear la conversación");
  return created;
}

export async function updateConversation(
  id: string,
  patch: {
    step: IntakeStep;
    brief: IntakeBrief;
    open: boolean;
    orderId: string | null;
    unclearDeadlineCount: number;
    customerName?: string | null;
  },
): Promise<void> {
  await sql(
    `update conversations
     set step = $2, brief = $3::jsonb, open = $4, order_id = $5, unclear_deadline_count = $6,
         customer_name = coalesce($7, customer_name), updated_at = now()
     where id = $1`,
    [
      id,
      patch.step,
      JSON.stringify(patch.brief),
      patch.open,
      patch.orderId,
      patch.unclearDeadlineCount,
      patch.customerName ?? null,
    ],
  );
}

export async function addMessage(input: {
  conversationId: string;
  direction: "inbound" | "outbound";
  body: string;
  mediaId?: string | null;
  whatsappMessageId?: string | null;
}): Promise<ChatMessage> {
  const id = newId("msg");
  await sql(
    `insert into messages (id, conversation_id, direction, body, media_id, whatsapp_message_id)
     values ($1, $2, $3, $4, $5, $6)`,
    [
      id,
      input.conversationId,
      input.direction,
      input.body,
      input.mediaId ?? null,
      input.whatsappMessageId ?? null,
    ],
  );
  const rows = await sql<MessageRow>("select * from messages where id = $1", [id]);
  return mapMessage(rows[0]);
}

export async function listMessages(conversationId: string): Promise<ChatMessage[]> {
  const rows = await sql<MessageRow>(
    "select * from messages where conversation_id = $1 order by created_at asc, id asc",
    [conversationId],
  );
  return rows.map(mapMessage);
}

export async function claimWhatsappMessage(messageId: string): Promise<boolean> {
  const rows = await sql<{ whatsapp_message_id: string }>(
    `insert into processed_messages (whatsapp_message_id) values ($1)
     on conflict (whatsapp_message_id) do nothing
     returning whatsapp_message_id`,
    [messageId],
  );
  return rows.length > 0;
}

export async function nextOrderCode(lane: "calcomanias" | "impresion_3d"): Promise<string> {
  const rows = await sql<{ next_value: number }>(
    "update order_counter set next_value = next_value + 1 where id = 1 returning next_value",
  );
  const value = rows[0]?.next_value ?? 1101;
  return `${lane === "calcomanias" ? "CAL" : "3D"}-${value}`;
}

export async function insertOrder(order: OrderRecord): Promise<void> {
  await sql(
    `insert into orders (
      id, code, conversation_id, customer_name, customer_phone, lane, service, description, dimensions, quantity,
      material, specs_raw, urgency, requested_date, deadline_raw, photo_status, photo_media_id, status,
      priority_override, date_override, workshop_notes, source
    ) values (
      $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22
    )`,
    [
      order.id,
      order.code,
      order.conversationId,
      order.customerName,
      order.customerPhone,
      order.lane,
      order.service,
      order.description,
      order.dimensions,
      order.quantity,
      order.material,
      order.specsRaw,
      order.urgency,
      order.requestedDate,
      order.deadlineRaw,
      order.photoStatus,
      order.photoMediaId,
      order.status,
      order.priorityOverride,
      order.dateOverride,
      order.workshopNotes,
      order.source,
    ],
  );
}

export async function getOrder(id: string): Promise<OrderRecord | null> {
  const rows = await sql<OrderRow>("select * from orders where id = $1", [id]);
  return rows[0] ? mapOrder(rows[0]) : null;
}

export async function listOrderRecords(): Promise<OrderRecord[]> {
  const rows = await sql<OrderRow>("select * from orders order by created_at asc");
  return rows.map(mapOrder);
}

export async function listScoredOrders(today = todayInArgentina()): Promise<ScoredOrder[]> {
  return sortOrders(await listOrderRecords(), today);
}

export async function updateOrder(
  id: string,
  patch: {
    status?: OrderStatus;
    priorityOverride?: PriorityBand | null;
    dateOverride?: string | null;
    workshopNotes?: string;
    photoStatus?: OrderRecord["photoStatus"];
    photoMediaId?: string | null;
  },
): Promise<OrderRecord | null> {
  const current = await getOrder(id);
  if (!current) return null;
  const next = {
    status: patch.status ?? current.status,
    priorityOverride: patch.priorityOverride === undefined ? current.priorityOverride : patch.priorityOverride,
    dateOverride: patch.dateOverride === undefined ? current.dateOverride : patch.dateOverride,
    workshopNotes: patch.workshopNotes ?? current.workshopNotes,
    photoStatus: patch.photoStatus ?? current.photoStatus,
    photoMediaId: patch.photoMediaId === undefined ? current.photoMediaId : patch.photoMediaId,
  };
  await sql(
    `update orders
     set status = $2, priority_override = $3, date_override = $4, workshop_notes = $5,
         photo_status = $6, photo_media_id = $7, updated_at = now()
     where id = $1`,
    [
      id,
      next.status,
      next.priorityOverride,
      next.dateOverride,
      next.workshopNotes,
      next.photoStatus,
      next.photoMediaId,
    ],
  );
  return getOrder(id);
}

export async function countOrders(): Promise<number> {
  const rows = await sql<{ count: string | number }>("select count(*)::int as count from orders");
  return Number(rows[0]?.count ?? 0);
}

export async function saveGoogleSync(record: GoogleSyncRecord): Promise<void> {
  await sql(
    `insert into google_sync (
      order_id, mode, status, folder_id, folder_url, photo_file_id, photo_url, doc_id, doc_url,
      event_id, event_url, brief_preview, last_error, synced_at
    ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
    on conflict (order_id) do update set
      mode = excluded.mode,
      status = excluded.status,
      folder_id = excluded.folder_id,
      folder_url = excluded.folder_url,
      photo_file_id = excluded.photo_file_id,
      photo_url = excluded.photo_url,
      doc_id = excluded.doc_id,
      doc_url = excluded.doc_url,
      event_id = excluded.event_id,
      event_url = excluded.event_url,
      brief_preview = excluded.brief_preview,
      last_error = excluded.last_error,
      synced_at = excluded.synced_at`,
    [
      record.orderId,
      record.mode,
      record.status,
      record.folderId,
      record.folderUrl,
      record.photoFileId,
      record.photoUrl,
      record.docId,
      record.docUrl,
      record.eventId,
      record.eventUrl,
      record.briefPreview,
      record.lastError,
      record.syncedAt,
    ],
  );
}

export async function getGoogleSync(orderId: string): Promise<GoogleSyncRecord | null> {
  const rows = await sql<{
    order_id: string;
    mode: string;
    status: string;
    folder_id: string | null;
    folder_url: string | null;
    photo_file_id: string | null;
    photo_url: string | null;
    doc_id: string | null;
    doc_url: string | null;
    event_id: string | null;
    event_url: string | null;
    brief_preview: string;
    last_error: string | null;
    synced_at: Date | string | null;
  }>("select * from google_sync where order_id = $1", [orderId]);
  const row = rows[0];
  if (!row) return null;
  if (row.mode !== "local" && row.mode !== "google") throw new Error("Modo de sync inválido");
  if (row.status !== "pendiente" && row.status !== "sincronizado" && row.status !== "error") {
    throw new Error("Estado de sync inválido");
  }
  return {
    orderId: row.order_id,
    mode: row.mode,
    status: row.status,
    folderId: row.folder_id,
    folderUrl: row.folder_url,
    photoFileId: row.photo_file_id,
    photoUrl: row.photo_url,
    docId: row.doc_id,
    docUrl: row.doc_url,
    eventId: row.event_id,
    eventUrl: row.event_url,
    briefPreview: row.brief_preview,
    lastError: row.last_error,
    syncedAt: row.synced_at ? iso(row.synced_at) : null,
  };
}

export function withSemaphore(order: ScoredOrder, today: string) {
  return { ...order, semaphore: semaphoreFor(order, today) };
}
