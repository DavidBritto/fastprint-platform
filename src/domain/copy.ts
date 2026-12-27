import { formatLongDate } from "./dates";
import type { IntakeBrief, OrderRecord, WorkLane } from "./types";
import { serviceLabel, urgencyLabel } from "./types";

export const COPY = {
  greeting:
    "¡Hola! Soy de Fast Print Gráficas. En unas pocas preguntas te dejo el pedido anotado.",
  askType:
    "¿Qué necesitás: calcos, vinilos o ploteos, impresión 3D, sublimación, estampados o lonas? Contame también, en una línea, qué tenés en mente.",
  reaskType:
    "No llegué a entender el tipo de trabajo. ¿Me lo repetís? Por ejemplo: «Calcos, logo para el local» o «Impresión 3D, un soporte».",
  askSpecsStickers:
    "Perfecto. ¿Qué medidas aproximadas, cuántas unidades y qué material o acabado? Por ejemplo: vinilo blanco, transparente o corte.",
  askSpecs3d:
    "Perfecto. ¿Qué medidas aproximadas, cuántas piezas y qué color o filamento? Por ejemplo: PLA, PETG, negro o blanco.",
  reaskSpecs: "Me falta un poco más de detalle. ¿Medidas, cantidad y material o color?",
  askDeadline:
    "¿Para cuándo lo necesitás? Podés decir urgente (24–48 h), esta semana, flexible, o una fecha.",
  reaskDeadline:
    "No ubiqué la fecha. ¿Lo necesitás urgente (24–48 h), esta semana, flexible, o me pasás un día?",
  askPhoto:
    "¿Me mandás una foto o imagen de ejemplo de lo que querés? Si todavía no la tenés, escribí «la mando después» y lo dejo marcado.",
  reaskPhoto:
    "Cuando puedas, mandame la foto de ejemplo. Si la enviás más tarde, escribí «la mando después».",
  photoKept: "La foto que mandaste ya quedó con el pedido.",
} as const;

export function askSpecs(lane: WorkLane): string {
  return lane === "calcomanias" ? COPY.askSpecsStickers : COPY.askSpecs3d;
}

export function orderSummaryMessage(order: OrderRecord): string {
  const photo =
    order.photoStatus === "adjunta"
      ? "Foto de ejemplo: recibida"
      : "Foto de ejemplo: falta, la podés mandar después";
  return [
    "Listo, quedó anotado.",
    "",
    `Pedido ${order.code}`,
    `${serviceLabel(order.service)}: ${order.description}`,
    `Medidas / cantidad / material: ${order.specsRaw}`,
    `Para: ${urgencyLabel(order.urgency)} · ${formatLongDate(order.dateOverride ?? order.requestedDate)}`,
    photo,
    "",
    "Lo sumé al calendario de entregas. Te aviso por acá cuando avance. ¡Gracias!",
  ].join("\n");
}

export function briefIsComplete(brief: IntakeBrief): boolean {
  return Boolean(
    brief.lane &&
      brief.service &&
      brief.description &&
      brief.specsRaw &&
      brief.urgency &&
      brief.requestedDate &&
      (brief.photoStatus === "adjunta" || brief.photoStatus === "falta_foto"),
  );
}
