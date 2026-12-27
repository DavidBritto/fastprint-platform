import { describe, expect, it } from "vitest";
import { customerWindow } from "../src/domain/chat-window";

describe("WhatsApp 24 hour window", () => {
  const now = new Date("2026-12-26T18:00:00.000Z");

  it("stays active within 24 hours of the last customer message", () => {
    const window = customerWindow("2026-12-26T10:00:00.000Z", now);
    expect(window.active).toBe(true);
    expect(window.label).toBe("Ventana 24h activa");
  });

  it("requires a template when the last customer message is older than 24 hours", () => {
    const window = customerWindow("2026-12-25T17:00:00.000Z", now);
    expect(window.active).toBe(false);
    expect(window.label).toBe("Fuera de 24h · Requiere plantilla");
  });
});
