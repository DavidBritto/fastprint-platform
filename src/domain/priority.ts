import { diffDays } from "./dates";
import type {
  OrderRecord,
  PriorityBand,
  PriorityFactor,
  ScoredOrder,
} from "./types";
import { priorityLabel } from "./types";

const BAND_RANK: Record<PriorityBand, number> = {
  urgente: 0,
  alta: 1,
  normal: 2,
  baja: 3,
};

export function bandFromScore(score: number): PriorityBand {
  if (score >= 160) return "urgente";
  if (score >= 110) return "alta";
  if (score >= 60) return "normal";
  return "baja";
}

/**
 * Deterministic priority. Higher score means the job should be delivered sooner.
 * Factors: urgency, days until the target date, workshop lane, and whether the
 * reference photo is already attached.
 */
export function scoreOrder(order: OrderRecord, today: string): ScoredOrder {
  const targetDate = order.dateOverride ?? order.requestedDate;
  const days = diffDays(today, targetDate);
  const factors: PriorityFactor[] = [];

  const urgencyPoints =
    order.urgency === "urgente" ? 100 : order.urgency === "esta_semana" ? 55 : 15;
  factors.push({
    label:
      order.urgency === "urgente"
        ? "El cliente lo pidió urgente"
        : order.urgency === "esta_semana"
          ? "Lo pidió para esta semana"
          : "El plazo es flexible",
    points: urgencyPoints,
  });

  let datePoints = 4;
  let dateLabel = "La fecha de entrega todavía está lejos";
  if (days <= 0) {
    datePoints = 80;
    dateLabel = "La fecha de entrega es hoy o ya pasó";
  } else if (days === 1) {
    datePoints = 65;
    dateLabel = "Hay que entregar mañana";
  } else if (days === 2) {
    datePoints = 50;
    dateLabel = "Faltan 2 días para la entrega";
  } else if (days <= 4) {
    datePoints = 30;
    dateLabel = `Faltan ${days} días para la entrega`;
  } else if (days <= 7) {
    datePoints = 15;
    dateLabel = `Faltan ${days} días para la entrega`;
  }
  factors.push({ label: dateLabel, points: datePoints });

  if (order.lane === "impresion_3d") {
    factors.push({
      label: "Impresión 3D: conviene arrancar antes por el tiempo de máquina",
      points: 8,
    });
  } else {
    factors.push({
      label: "Calcomanías: el tiempo de producción es más corto",
      points: 3,
    });
  }

  if (order.photoStatus === "adjunta") {
    factors.push({ label: "Hay foto de ejemplo, el brief está completo", points: 12 });
  } else {
    factors.push({
      label: "Falta la foto de ejemplo, el brief todavía no está cerrado",
      points: -8,
    });
  }

  if (order.status === "listo") {
    factors.push({ label: "Ya está listo para entregar", points: -40 });
  } else if (order.status === "entregado") {
    factors.push({ label: "Ya fue entregado", points: -200 });
  } else if (order.status === "aprobado") {
    factors.push({ label: "Aprobado para producción", points: 4 });
  }

  const priorityScore = factors.reduce((sum, factor) => sum + factor.points, 0);
  const computedBand = bandFromScore(priorityScore);
  const priorityBand = order.priorityOverride ?? computedBand;
  const overrideNote = order.priorityOverride
    ? ` El taller fijó la prioridad en ${priorityLabel(order.priorityOverride)}.`
    : "";
  const priorityExplanation = `${factors
    .map((factor) => `${factor.label} (${factor.points > 0 ? "+" : ""}${factor.points})`)
    .join(". ")}. Puntaje ${priorityScore}, prioridad calculada ${priorityLabel(computedBand)}.${overrideNote}`;

  return {
    ...order,
    targetDate,
    priorityScore,
    computedBand,
    priorityBand,
    priorityFactors: factors,
    priorityExplanation,
  };
}

export function compareScoredOrders(a: ScoredOrder, b: ScoredOrder): number {
  const aDone = a.status === "entregado" ? 1 : 0;
  const bDone = b.status === "entregado" ? 1 : 0;
  if (aDone !== bDone) return aDone - bDone;
  const band = BAND_RANK[a.priorityBand] - BAND_RANK[b.priorityBand];
  if (band !== 0) return band;
  if (a.priorityScore !== b.priorityScore) return b.priorityScore - a.priorityScore;
  if (a.targetDate !== b.targetDate) return a.targetDate < b.targetDate ? -1 : 1;
  return a.createdAt < b.createdAt ? -1 : 1;
}

export function sortOrders(orders: OrderRecord[], today: string): ScoredOrder[] {
  return orders.map((order) => scoreOrder(order, today)).sort(compareScoredOrders);
}
