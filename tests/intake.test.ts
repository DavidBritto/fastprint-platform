import { describe, expect, it } from "vitest";
import { advanceIntake, canTransition, detectService, startSnapshot } from "../src/domain/intake";

const today = "2026-12-26";

describe("intake state machine", () => {
  it("greets and then walks the four questions through to a completed brief", () => {
    let state = startSnapshot();
    let result = advanceIntake(state, { text: "Hola", hasImage: false, mediaId: null }, today);
    expect(result.step).toBe("tipo_y_descripcion");
    expect(result.replies.join(" ")).toContain("calcos");

    state = result;
    result = advanceIntake(state, { text: "Calcomanías, logo para el local", hasImage: false, mediaId: null }, today);
    expect(result.step).toBe("medidas_cantidad_material");
    expect(result.brief.lane).toBe("calcomanias");
    expect(result.brief.service).toBe("calcos");
    expect(canTransition("tipo_y_descripcion", result.step)).toBe(true);

    state = result;
    result = advanceIntake(
      state,
      { text: "8 x 8 cm, 100 unidades, vinilo blanco", hasImage: false, mediaId: null },
      today,
    );
    expect(result.step).toBe("fecha_urgencia");
    expect(result.brief.quantity).toBe("100");

    state = result;
    result = advanceIntake(state, { text: "Urgente, para mañana", hasImage: false, mediaId: null }, today);
    expect(result.step).toBe("foto_ejemplo");
    expect(result.brief.urgency).toBe("urgente");
    expect(result.brief.requestedDate).toBe("2026-12-27");

    state = result;
    result = advanceIntake(state, { text: "", hasImage: true, mediaId: "media_foto" }, today);
    expect(result.justCompleted).toBe(true);
    expect(result.step).toBe("completo");
    expect(result.brief.photoStatus).toBe("adjunta");
    expect(result.brief.photoMediaId).toBe("media_foto");
  });

  it("lets the customer continue without a photo and marks falta foto", () => {
    let state = startSnapshot();
    const turns = [
      "Impresión 3D, soporte de celular",
      "12 cm, 2 piezas, PLA negro",
      "Esta semana",
      "La mando después",
    ];
    let result = advanceIntake(state, { text: turns[0], hasImage: false, mediaId: null }, today);
    for (const text of turns.slice(1)) {
      result = advanceIntake(result, { text, hasImage: false, mediaId: null }, today);
    }
    expect(result.justCompleted).toBe(true);
    expect(result.brief.lane).toBe("impresion_3d");
    expect(result.brief.service).toBe("impresion_3d");
    expect(result.brief.photoStatus).toBe("falta_foto");
  });

  it("recognizes the six workshop services", () => {
    expect(detectService("Calcos, logo del local")).toBe("calcos");
    expect(detectService("Vinilos, ploteo de la vidriera")).toBe("vinilos");
    expect(detectService("Impresión 3D, soporte")).toBe("impresion_3d");
    expect(detectService("Sublimación de remeras")).toBe("sublimacion");
    expect(detectService("Estampados para el club")).toBe("estampados");
    expect(detectService("Lona para el frente")).toBe("lonas");
  });

  it("reasks when the work type is unclear and does not move backward", () => {
    const greeted = advanceIntake(startSnapshot(), { text: "Hola", hasImage: false, mediaId: null }, today);
    const again = advanceIntake(greeted, { text: "Quiero un presupuesto", hasImage: false, mediaId: null }, today);
    expect(again.step).toBe("tipo_y_descripcion");
    expect(again.replies[0]).toContain("No llegué a entender");
    expect(canTransition("fecha_urgencia", "tipo_y_descripcion")).toBe(false);
  });
});
