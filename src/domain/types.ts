/** Workshop lane the customer is ordering. */
export type WorkLane = "calcomanias" | "impresion_3d";

/** Real Fast Print services shown on tags and filters. */
export type WorkshopService =
  | "calcos"
  | "vinilos"
  | "impresion_3d"
  | "sublimacion"
  | "estampados"
  | "lonas";

/** How soon the customer needs the job. */
export type UrgencyLevel = "urgente" | "esta_semana" | "flexible";

/** Visible priority band on the delivery calendar. */
export type PriorityBand = "urgente" | "alta" | "normal" | "baja";

/** Owner-facing production status. */
export type OrderStatus =
  | "nuevo"
  | "en_revision"
  | "aprobado"
  | "en_produccion"
  | "listo"
  | "entregado";

/**
 * Intake steps. The machine only moves forward, except a re-ask that stays
 * on the same step when the answer cannot be classified.
 */
export type IntakeStep =
  | "tipo_y_descripcion"
  | "medidas_cantidad_material"
  | "fecha_urgencia"
  | "foto_ejemplo"
  | "completo";

export type PhotoStatus = "pendiente" | "adjunta" | "falta_foto";

export type ConversationChannel = "whatsapp" | "simulador";

export type OrderSource = "whatsapp" | "simulador" | "muestra";

export type MessageDirection = "inbound" | "outbound";

export interface IntakeBrief {
  lane: WorkLane | null;
  service: WorkshopService | null;
  description: string | null;
  specsRaw: string | null;
  dimensions: string | null;
  quantity: string | null;
  material: string | null;
  urgency: UrgencyLevel | null;
  /** ISO date YYYY-MM-DD in Argentina, when known. */
  requestedDate: string | null;
  deadlineRaw: string | null;
  photoStatus: PhotoStatus;
  photoMediaId: string | null;
  greeted: boolean;
}

export interface Conversation {
  id: string;
  phone: string;
  customerName: string | null;
  channel: ConversationChannel;
  step: IntakeStep;
  brief: IntakeBrief;
  open: boolean;
  orderId: string | null;
  unclearDeadlineCount: number;
  /** When true, inbound messages are stored and the intake bot does not reply. */
  botPaused: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  direction: MessageDirection;
  body: string;
  mediaId: string | null;
  whatsappMessageId: string | null;
  createdAt: string;
}

export interface MediaAsset {
  id: string;
  mimeType: string;
  bytes: Uint8Array;
  createdAt: string;
}

export interface OrderRecord {
  id: string;
  code: string;
  conversationId: string | null;
  customerName: string;
  customerPhone: string;
  lane: WorkLane;
  service: WorkshopService;
  description: string;
  dimensions: string;
  quantity: string;
  material: string;
  specsRaw: string;
  urgency: UrgencyLevel;
  requestedDate: string;
  deadlineRaw: string;
  photoStatus: PhotoStatus;
  photoMediaId: string | null;
  status: OrderStatus;
  priorityOverride: PriorityBand | null;
  dateOverride: string | null;
  workshopNotes: string;
  source: OrderSource;
  createdAt: string;
  updatedAt: string;
}

export interface PriorityFactor {
  label: string;
  points: number;
}

export interface ScoredOrder extends OrderRecord {
  targetDate: string;
  priorityScore: number;
  computedBand: PriorityBand;
  priorityBand: PriorityBand;
  priorityFactors: PriorityFactor[];
  priorityExplanation: string;
}

export const WORK_LANES: readonly WorkLane[] = ["calcomanias", "impresion_3d"];
export const WORKSHOP_SERVICES: readonly WorkshopService[] = [
  "calcos",
  "vinilos",
  "impresion_3d",
  "sublimacion",
  "estampados",
  "lonas",
];
export const URGENCY_LEVELS: readonly UrgencyLevel[] = ["urgente", "esta_semana", "flexible"];
export const PRIORITY_BANDS: readonly PriorityBand[] = ["urgente", "alta", "normal", "baja"];
export const ORDER_STATUSES: readonly OrderStatus[] = [
  "nuevo",
  "en_revision",
  "aprobado",
  "en_produccion",
  "listo",
  "entregado",
];

export const INTAKE_STEPS: readonly IntakeStep[] = [
  "tipo_y_descripcion",
  "medidas_cantidad_material",
  "fecha_urgencia",
  "foto_ejemplo",
  "completo",
];

export function emptyBrief(): IntakeBrief {
  return {
    lane: null,
    service: null,
    description: null,
    specsRaw: null,
    dimensions: null,
    quantity: null,
    material: null,
    urgency: null,
    requestedDate: null,
    deadlineRaw: null,
    photoStatus: "pendiente",
    photoMediaId: null,
    greeted: false,
  };
}

export function isWorkLane(value: string): value is WorkLane {
  return (WORK_LANES as readonly string[]).includes(value);
}

export function isWorkshopService(value: string): value is WorkshopService {
  return (WORKSHOP_SERVICES as readonly string[]).includes(value);
}

export function isUrgencyLevel(value: string): value is UrgencyLevel {
  return (URGENCY_LEVELS as readonly string[]).includes(value);
}

export function isPriorityBand(value: string): value is PriorityBand {
  return (PRIORITY_BANDS as readonly string[]).includes(value);
}

export function isOrderStatus(value: string): value is OrderStatus {
  return (ORDER_STATUSES as readonly string[]).includes(value);
}

export function isIntakeStep(value: string): value is IntakeStep {
  return (INTAKE_STEPS as readonly string[]).includes(value);
}

export function laneLabel(lane: WorkLane): string {
  return lane === "calcomanias" ? "Calcomanías" : "Impresión 3D";
}

export function serviceLabel(service: WorkshopService): string {
  switch (service) {
    case "calcos":
      return "Calcos";
    case "vinilos":
      return "Vinilos / Ploteos";
    case "impresion_3d":
      return "Impresión 3D";
    case "sublimacion":
      return "Sublimación";
    case "estampados":
      return "Estampados";
    case "lonas":
      return "Lonas";
  }
}

export function laneForService(service: WorkshopService): WorkLane {
  return service === "impresion_3d" ? "impresion_3d" : "calcomanias";
}

export function urgencyLabel(urgency: UrgencyLevel): string {
  if (urgency === "urgente") return "Urgente (24–48 h)";
  if (urgency === "esta_semana") return "Esta semana";
  return "Flexible";
}

export function priorityLabel(band: PriorityBand): string {
  if (band === "urgente") return "Urgente";
  if (band === "alta") return "Alta";
  if (band === "normal") return "Normal";
  return "Baja";
}

export function statusLabel(status: OrderStatus): string {
  switch (status) {
    case "nuevo":
      return "Nuevo";
    case "en_revision":
      return "En revisión";
    case "aprobado":
      return "Aprobado";
    case "en_produccion":
      return "En producción";
    case "listo":
      return "Listo";
    case "entregado":
      return "Entregado";
  }
}

export function photoLabel(status: PhotoStatus): string {
  if (status === "adjunta") return "Foto adjunta";
  if (status === "falta_foto") return "Falta foto";
  return "Foto pendiente";
}
