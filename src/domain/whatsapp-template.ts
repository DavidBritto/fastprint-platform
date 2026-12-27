import { serviceLabel, statusLabel, type OrderRecord } from "./types";

/** Meta utility template submitted for order status updates. */
export const STATUS_UPDATE_TEMPLATE = {
  name: "actualizacion_pedido_taller",
  language: "es_AR",
} as const;

export interface StatusUpdateTemplateParams {
  customerName: string;
  orderSummary: string;
  statusLabel: string;
}

export function statusUpdateParams(order: Pick<OrderRecord, "customerName" | "service" | "description" | "code" | "status">): StatusUpdateTemplateParams {
  const summary = `${order.code} · ${serviceLabel(order.service)} · ${order.description}`.replace(/\s+/g, " ").trim();
  return {
    customerName: order.customerName.trim() || "Cliente",
    orderSummary: summary.slice(0, 120),
    statusLabel: statusLabel(order.status),
  };
}
