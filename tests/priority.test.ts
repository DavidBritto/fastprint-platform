import { describe, expect, it } from "vitest";
import { sortOrders } from "../src/domain/priority";
import { semaphoreFor } from "../src/domain/semaphore";
import type { OrderRecord } from "../src/domain/types";

const today = "2026-12-26";

function order(partial: Partial<OrderRecord> & Pick<OrderRecord, "id" | "code">): OrderRecord {
  return {
    conversationId: null,
    customerName: "Cliente",
    customerPhone: "54911",
    lane: "calcomanias",
    service: "calcos",
    description: "Logo",
    dimensions: "8 cm",
    quantity: "10",
    material: "vinilo",
    specsRaw: "8 cm, 10 unidades, vinilo",
    urgency: "flexible",
    requestedDate: "2027-01-10",
    deadlineRaw: "Flexible",
    photoStatus: "adjunta",
    photoMediaId: "media_x",
    status: "nuevo",
    priorityOverride: null,
    dateOverride: null,
    workshopNotes: "",
    source: "muestra",
    createdAt: "2026-12-20T12:00:00.000Z",
    updatedAt: "2026-12-20T12:00:00.000Z",
    ...partial,
  };
}

describe("priority calendar and semaphore", () => {
  it("marks overdue, due today, and customer-urgent jobs red", () => {
    expect(semaphoreFor(order({ id: "1", code: "A", requestedDate: "2026-12-25" }), today).level).toBe("rojo");
    expect(semaphoreFor(order({ id: "2", code: "B", requestedDate: "2026-12-26" }), today).level).toBe("rojo");
    expect(
      semaphoreFor(order({ id: "3", code: "C", urgency: "urgente", requestedDate: "2027-01-04" }), today).level,
    ).toBe("rojo");
  });

  it("marks delivery in 24 to 48 hours yellow, and later delivery green", () => {
    expect(semaphoreFor(order({ id: "4", code: "D", requestedDate: "2026-12-27" }), today).level).toBe("amarillo");
    expect(semaphoreFor(order({ id: "5", code: "E", requestedDate: "2026-12-28" }), today).level).toBe("amarillo");
    expect(semaphoreFor(order({ id: "6", code: "F", requestedDate: "2026-12-29" }), today).level).toBe("verde");
    expect(
      semaphoreFor(order({ id: "7", code: "G", photoStatus: "falta_foto", photoMediaId: null }), today).level,
    ).toBe("verde");
  });

  it("orders the queue by band, then score, and leaves delivered jobs last", () => {
    const sorted = sortOrders(
      [
        order({ id: "late", code: "CAL-1", urgency: "flexible", requestedDate: "2027-01-12" }),
        order({
          id: "urgent",
          code: "3D-2",
          lane: "impresion_3d",
          service: "impresion_3d",
          urgency: "urgente",
          requestedDate: "2026-12-27",
        }),
        order({ id: "done", code: "CAL-3", status: "entregado", urgency: "urgente", requestedDate: "2026-12-26" }),
      ],
      today,
    );
    expect(sorted.map((item) => item.id)).toEqual(["urgent", "late", "done"]);
    expect(sorted[0].priorityScore).toBeGreaterThan(sorted[1].priorityScore);
  });
});
