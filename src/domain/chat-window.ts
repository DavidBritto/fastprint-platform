export const CUSTOMER_WINDOW_MS = 24 * 60 * 60 * 1000;

export type CustomerWindow = {
  active: boolean;
  lastInboundAt: string | null;
  label: string;
};

/** WhatsApp free-text replies are allowed for 24 hours after the customer's last message. */
export function customerWindow(lastInboundAt: string | null, now: Date = new Date()): CustomerWindow {
  if (!lastInboundAt) {
    return {
      active: false,
      lastInboundAt: null,
      label: "Fuera de 24h · Requiere plantilla",
    };
  }
  const elapsed = now.getTime() - new Date(lastInboundAt).getTime();
  const active = Number.isFinite(elapsed) && elapsed >= 0 && elapsed < CUSTOMER_WINDOW_MS;
  return {
    active,
    lastInboundAt,
    label: active ? "Ventana 24h activa" : "Fuera de 24h · Requiere plantilla",
  };
}
