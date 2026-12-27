import { diffDays } from "./dates";
import type { OrderRecord, PhotoStatus } from "./types";

/** Three-level workshop traffic light. This is the primary visual signal. */
export type SemaphoreLevel = "rojo" | "amarillo" | "verde";

export interface Semaphore {
  level: SemaphoreLevel;
  label: string;
  shortLabel: string;
  reason: string;
}

export const SEMAPHORE_LEVELS: readonly SemaphoreLevel[] = ["rojo", "amarillo", "verde"];

export function isSemaphoreLevel(value: string): value is SemaphoreLevel {
  return (SEMAPHORE_LEVELS as readonly string[]).includes(value);
}

export function semaphoreLabel(level: SemaphoreLevel): string {
  if (level === "rojo") return "Rojo · Urgente";
  if (level === "amarillo") return "Amarillo · Próximo";
  return "Verde · Al día";
}

export function semaphoreShortLabel(level: SemaphoreLevel): string {
  if (level === "rojo") return "Rojo";
  if (level === "amarillo") return "Amarillo";
  return "Verde";
}

export function semaphoreEmoji(level: SemaphoreLevel): string {
  if (level === "rojo") return "🔴";
  if (level === "amarillo") return "🟡";
  return "🟢";
}

/**
 * Traffic light rules:
 * - Rojo: due today or overdue. A job the customer marked urgent is also red.
 * - Amarillo: delivery in 24–48 hours.
 * - Verde: delivery more than 48 hours away.
 */
export function semaphoreFor(
  order: Pick<OrderRecord, "urgency" | "requestedDate" | "dateOverride">,
  today: string,
): Semaphore {
  const targetDate = order.dateOverride ?? order.requestedDate;
  const days = diffDays(today, targetDate);

  if (days < 0) {
    return make("rojo", `La entrega está atrasada desde el ${targetDate}.`);
  }
  if (days === 0) {
    return make("rojo", "La entrega vence hoy.");
  }
  if (order.urgency === "urgente") {
    return make("rojo", "El cliente lo marcó como urgente.");
  }
  if (days <= 2) {
    return make("amarillo", "La entrega cae en las próximas 24–48 horas.");
  }
  return make("verde", "La entrega es en más de 48 horas.");
}

function make(level: SemaphoreLevel, reason: string): Semaphore {
  return {
    level,
    label: semaphoreLabel(level),
    shortLabel: semaphoreShortLabel(level),
    reason,
  };
}

export function photoMissing(status: PhotoStatus): boolean {
  return status !== "adjunta";
}
