import { COPY, askSpecs, briefIsComplete } from "./copy";
import { dateForUrgency, diffDays, parseRequestedDate } from "./dates";
import type { IntakeBrief, IntakeStep, UrgencyLevel, WorkLane, WorkshopService } from "./types";
import { emptyBrief, laneForService } from "./types";

export interface InboundTurn {
  text: string;
  hasImage: boolean;
  mediaId: string | null;
}

export interface IntakeSnapshot {
  step: IntakeStep;
  brief: IntakeBrief;
  unclearDeadlineCount: number;
}

export interface IntakeAdvance {
  step: IntakeStep;
  brief: IntakeBrief;
  unclearDeadlineCount: number;
  replies: string[];
  /** True only on the transition into completo. */
  justCompleted: boolean;
}

const GREETING_ONLY =
  /^(hola|buen dia|buenas|buenos dias|buenas tardes|buenas noches|hey|info|consulta|precio|precios)[\s!.?]*$/i;

export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function isGreetingOnly(text: string): boolean {
  return GREETING_ONLY.test(normalizeText(text));
}

export function detectService(text: string): WorkshopService | null {
  const normalized = normalizeText(text);
  const checks: Array<[WorkshopService, RegExp]> = [
    ["impresion_3d", /\b(impresion 3d|impresora 3d|3d|filamento|pla|petg|resina)\b/],
    ["vinilos", /\b(vinilos?|ploteos?|ploteo)\b/],
    ["sublimacion", /\bsublimacion\b/],
    ["estampados", /\bestampados?\b/],
    ["lonas", /\blonas?\b/],
    ["calcos", /\b(calcomanias?|calcos?|stickers?|etiquetas?)\b/],
  ];
  let best: { service: WorkshopService; at: number } | null = null;
  for (const [service, pattern] of checks) {
    const at = normalized.search(pattern);
    if (at >= 0 && (best === null || at < best.at)) best = { service, at };
  }
  if (best) return best.service;
  if (/\bimpresion\b/.test(normalized)) return "impresion_3d";
  return null;
}

export function detectLane(text: string): WorkLane | null {
  const service = detectService(text);
  return service ? laneForService(service) : null;
}

export function extractDescription(text: string, lane: WorkLane): string {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (cleaned.length === 0) {
    return lane === "calcomanias" ? "Calcomanías" : "Impresión 3D";
  }
  return cleaned.slice(0, 280);
}

export function parseSpecs(text: string): {
  specsRaw: string;
  dimensions: string | null;
  quantity: string | null;
  material: string | null;
} | null {
  const specsRaw = text.replace(/\s+/g, " ").trim();
  if (specsRaw.length < 3) return null;

  const quantityMatch =
    specsRaw.match(/\b(\d+)\s*(unidades|unidad|u\.|stickers?|calcos?|calcomanias?|piezas?|un\.?)\b/i) ??
    specsRaw.match(/\b(\d+)\b(?!\s*(?:x|por|cm|mm)\b)/i);
  const dimensionMatch = specsRaw.match(
    /\b(\d+(?:[.,]\d+)?\s*(?:x|por)\s*\d+(?:[.,]\d+)?\s*(?:cm|mm|m)?|\d+(?:[.,]\d+)?\s*(?:cm|mm))\b/i,
  );
  const materialMatch = specsRaw.match(
    /\b(vinilo(?:\s+\w+)?|transparente|blanco|negro|mate|brillante|corte|holografico|pla|petg|resina|abs|nylon|rojo|azul|verde|amarillo)\b/i,
  );

  return {
    specsRaw: specsRaw.slice(0, 400),
    dimensions: dimensionMatch ? dimensionMatch[1] : null,
    quantity: quantityMatch ? quantityMatch[1] : null,
    material: materialMatch ? materialMatch[1] : null,
  };
}

export function parseUrgency(text: string): UrgencyLevel | null {
  const normalized = normalizeText(text);
  if (
    /\b(urgente|urgencia|para ayer|lo antes posible|cuanto antes|hoy|manana|24\s*h|48\s*h|24-48|24 a 48)\b/.test(
      normalized,
    )
  ) {
    return "urgente";
  }
  if (/\b(esta semana|en la semana|antes del viernes|para el viernes|semana)\b/.test(normalized)) {
    return "esta_semana";
  }
  if (
    /\b(flexible|sin apuro|sin prisa|cuando puedan|cuando puedan|no hay apuro|tranqui|mas adelante)\b/.test(
      normalized,
    )
  ) {
    return "flexible";
  }
  return null;
}

export function urgencyFromDate(requestedDate: string, today: string): UrgencyLevel {
  const days = diffDays(today, requestedDate);
  if (days <= 2) return "urgente";
  if (days <= 7) return "esta_semana";
  return "flexible";
}

export function wantsToSendPhotoLater(text: string): boolean {
  const normalized = normalizeText(text);
  return /\b(despues|luego|mas tarde|no tengo|ahora no|sin foto|la mando|te la mando|todavia no|aun no)\b/.test(
    normalized,
  );
}

function attachImage(brief: IntakeBrief, turn: InboundTurn): IntakeBrief {
  if (!turn.hasImage || !turn.mediaId) return brief;
  return {
    ...brief,
    photoStatus: "adjunta",
    photoMediaId: turn.mediaId,
  };
}

function nextQuestion(step: IntakeStep, brief: IntakeBrief): string {
  if (step === "tipo_y_descripcion") return `${COPY.greeting}\n\n${COPY.askType}`;
  if (step === "medidas_cantidad_material" && brief.lane) return askSpecs(brief.lane);
  if (step === "fecha_urgencia") return COPY.askDeadline;
  if (step === "foto_ejemplo") return COPY.askPhoto;
  return COPY.askType;
}

/**
 * Advance the intake by one customer turn.
 * Invariants:
 * - steps never move backward
 * - completo is reached only with a complete brief
 * - a photo may arrive early and is kept
 * - saying the photo comes later marks falta_foto and still completes
 */
export function advanceIntake(
  snapshot: IntakeSnapshot,
  turn: InboundTurn,
  today: string,
): IntakeAdvance {
  if (snapshot.step === "completo") {
    return {
      step: "completo",
      brief: snapshot.brief,
      unclearDeadlineCount: snapshot.unclearDeadlineCount,
      replies: [],
      justCompleted: false,
    };
  }

  let brief = attachImage({ ...snapshot.brief }, turn);
  let step: IntakeStep = snapshot.step;
  let unclearDeadlineCount = snapshot.unclearDeadlineCount;
  const replies: string[] = [];
  const text = turn.text.trim();

  if (!brief.greeted) {
    brief = { ...brief, greeted: true };
    if (!text || isGreetingOnly(text)) {
      if (turn.hasImage) {
        replies.push(COPY.photoKept);
      }
      replies.push(nextQuestion("tipo_y_descripcion", brief));
      return { step, brief, unclearDeadlineCount, replies, justCompleted: false };
    }
  }

  if (step === "tipo_y_descripcion") {
    const service = detectService(text);
    const lane = service ? laneForService(service) : null;
    if (!lane || !service) {
      replies.push(COPY.reaskType);
      return { step, brief, unclearDeadlineCount, replies, justCompleted: false };
    }
    brief = {
      ...brief,
      lane,
      service,
      description: extractDescription(text, lane),
    };
    step = "medidas_cantidad_material";
    replies.push(askSpecs(lane));
    return { step, brief, unclearDeadlineCount, replies, justCompleted: false };
  }

  if (step === "medidas_cantidad_material") {
    const specs = parseSpecs(text);
    if (!specs) {
      replies.push(COPY.reaskSpecs);
      return { step, brief, unclearDeadlineCount, replies, justCompleted: false };
    }
    brief = { ...brief, ...specs };
    step = "fecha_urgencia";
    replies.push(COPY.askDeadline);
    return { step, brief, unclearDeadlineCount, replies, justCompleted: false };
  }

  if (step === "fecha_urgencia") {
    const parsedDate = text ? parseRequestedDate(text, today) : null;
    const parsedUrgency = text ? parseUrgency(text) : null;
    if (!parsedDate && !parsedUrgency) {
      unclearDeadlineCount += 1;
      if (unclearDeadlineCount < 2) {
        replies.push(COPY.reaskDeadline);
        return { step, brief, unclearDeadlineCount, replies, justCompleted: false };
      }
      brief = {
        ...brief,
        urgency: "flexible",
        requestedDate: dateForUrgency("flexible", today),
        deadlineRaw: text || "Sin fecha clara, tomado como flexible",
      };
    } else {
      const urgency = parsedUrgency ?? (parsedDate ? urgencyFromDate(parsedDate, today) : "flexible");
      const requestedDate = parsedDate ?? dateForUrgency(urgency, today);
      brief = {
        ...brief,
        urgency,
        requestedDate,
        deadlineRaw: text.slice(0, 240),
      };
    }
    if (brief.photoStatus === "adjunta") {
      step = "completo";
      replies.push(COPY.photoKept);
      return finish(step, brief, unclearDeadlineCount, replies);
    }
    step = "foto_ejemplo";
    replies.push(COPY.askPhoto);
    return { step, brief, unclearDeadlineCount, replies, justCompleted: false };
  }

  // foto_ejemplo
  if (turn.hasImage && turn.mediaId) {
    brief = {
      ...brief,
      photoStatus: "adjunta",
      photoMediaId: turn.mediaId,
    };
    step = "completo";
    return finish(step, brief, unclearDeadlineCount, replies);
  }
  if (wantsToSendPhotoLater(text)) {
    brief = { ...brief, photoStatus: "falta_foto", photoMediaId: null };
    step = "completo";
    return finish(step, brief, unclearDeadlineCount, replies);
  }
  replies.push(COPY.reaskPhoto);
  return { step: "foto_ejemplo", brief, unclearDeadlineCount, replies, justCompleted: false };
}

function finish(
  step: IntakeStep,
  brief: IntakeBrief,
  unclearDeadlineCount: number,
  replies: string[],
): IntakeAdvance {
  if (step !== "completo" || !briefIsComplete(brief)) {
    throw new Error("Intake reached completo without a complete brief");
  }
  return {
    step: "completo",
    brief,
    unclearDeadlineCount,
    replies,
    justCompleted: true,
  };
}

export function startSnapshot(): IntakeSnapshot {
  return {
    step: "tipo_y_descripcion",
    brief: emptyBrief(),
    unclearDeadlineCount: 0,
  };
}

/** Legal forward edges. A re-ask stays on the same step. */
export function canTransition(from: IntakeStep, to: IntakeStep): boolean {
  if (from === to) return true;
  const order: IntakeStep[] = [
    "tipo_y_descripcion",
    "medidas_cantidad_material",
    "fecha_urgencia",
    "foto_ejemplo",
    "completo",
  ];
  const fromIndex = order.indexOf(from);
  const toIndex = order.indexOf(to);
  if (from === "fecha_urgencia" && to === "completo") return true;
  return toIndex === fromIndex + 1;
}
