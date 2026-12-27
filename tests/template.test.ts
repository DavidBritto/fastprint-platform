import { describe, expect, it } from "vitest";
import { STATUS_UPDATE_TEMPLATE, statusUpdateParams } from "../src/domain/whatsapp-template";

describe("WhatsApp status template", () => {
  it("uses the submitted utility template and its three body parameters", () => {
    expect(STATUS_UPDATE_TEMPLATE).toEqual({
      name: "actualizacion_pedido_taller",
      language: "es_AR",
    });
    expect(
      statusUpdateParams({
        customerName: "Lucía Fernández",
        service: "calcos",
        description: "Logo del food truck",
        code: "CAL-1101",
        status: "en_produccion",
      }),
    ).toEqual({
      customerName: "Lucía Fernández",
      orderSummary: "CAL-1101 · Calcos · Logo del food truck",
      statusLabel: "En producción",
    });
  });
});
