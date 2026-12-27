import { formatLongDate } from "./dates";
import { semaphoreEmoji, semaphoreFor } from "./semaphore";
import type { ChatMessage, ScoredOrder } from "./types";
import { photoLabel, serviceLabel, statusLabel, urgencyLabel } from "./types";

export interface BriefDocument {
  title: string;
  body: string;
}

/** Structured order brief used for the Google Doc and the local preview. */
export function buildBriefDocument(
  order: ScoredOrder,
  today: string,
  photoLink: string | null,
  transcript: ChatMessage[] = [],
): BriefDocument {
  const light = semaphoreFor(order, today);
  const title = `${semaphoreEmoji(light.level)} ${order.code} · ${serviceLabel(order.service)} · ${order.customerName}`;
  const lines = [
    title,
    "",
    `Semáforo: ${light.label}`,
    `Motivo: ${light.reason}`,
    `Estado del taller: ${statusLabel(order.status)}`,
    `Entrega objetivo: ${formatLongDate(order.targetDate)}`,
    "",
    "Cliente",
    `Nombre: ${order.customerName}`,
    `WhatsApp: ${order.customerPhone}`,
    "",
    "Brief de las preguntas de ingreso",
    `1. Tipo y descripción: ${serviceLabel(order.service)}. ${order.description}`,
    `2. Medidas, cantidad y material: ${order.specsRaw}`,
    `   Medidas: ${order.dimensions || "sin dato aparte"}`,
    `   Cantidad: ${order.quantity || "sin dato aparte"}`,
    `   Material / acabado: ${order.material || "sin dato aparte"}`,
    `3. Fecha o urgencia: ${urgencyLabel(order.urgency)}. ${order.deadlineRaw}`,
    `4. Foto de ejemplo: ${photoLabel(order.photoStatus)}`,
    photoLink ? `Foto en Drive: ${photoLink}` : "Foto en Drive: todavía no hay archivo",
    "",
    "Prioridad",
    order.priorityExplanation,
    "",
    "Notas del taller",
    order.workshopNotes.trim() || "Sin notas.",
  ];

  if (transcript.length > 0) {
    lines.push("", "Conversación");
    for (const message of transcript) {
      const who = message.direction === "inbound" ? order.customerName : "Taller";
      lines.push(`${who}: ${message.body}`);
    }
  }

  return { title, body: lines.join("\n") };
}

export function calendarEventTitle(order: ScoredOrder, today: string): string {
  const light = semaphoreFor(order, today);
  return `${semaphoreEmoji(light.level)} ${serviceLabel(order.service)} · ${order.code} · ${order.customerName}`;
}
