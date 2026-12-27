import { addDays, todayInArgentina } from "../domain/dates";
import type { OrderRecord, WorkLane, WorkshopService } from "../domain/types";
import { syncOrderToGoogle } from "./google/sync";
import { newId } from "./ids";
import {
  addMessage,
  countOrders,
  createConversation,
  insertOrder,
  saveMedia,
  updateConversation,
} from "./store";
import { emptyBrief } from "../domain/types";

function svgCard(title: string, subtitle: string, fill: string, accent: string): Uint8Array {
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420" viewBox="0 0 640 420">
  <rect width="640" height="420" fill="${fill}"/>
  <rect x="28" y="28" width="584" height="364" rx="28" fill="#fffaf3" stroke="${accent}" stroke-width="6"/>
  <circle cx="120" cy="150" r="46" fill="${accent}"/>
  <text x="190" y="145" font-family="Georgia, serif" font-size="36" fill="#1c1915">${escapeXml(title)}</text>
  <text x="190" y="190" font-family="Georgia, serif" font-size="22" fill="#5c564c">${escapeXml(subtitle)}</text>
  <text x="64" y="330" font-family="Georgia, serif" font-size="20" fill="#5c564c">Foto de ejemplo · muestra del taller</text>
</svg>`;
  return new TextEncoder().encode(svg);
}

function escapeXml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

type SeedSpec = {
  code: string;
  name: string;
  phone: string;
  lane: WorkLane;
  service: WorkshopService;
  description: string;
  specs: string;
  dimensions: string;
  quantity: string;
  material: string;
  urgency: OrderRecord["urgency"];
  days: number;
  photo: boolean;
  status: OrderRecord["status"];
  notes: string;
  transcript: string[];
};

export async function seedSampleOrdersIfEmpty(): Promise<void> {
  if ((await countOrders()) > 0) return;
  const today = todayInArgentina();
  const samples: SeedSpec[] = [
    {
      code: "CAL-1101",
      name: "Lucía Fernández",
      phone: "5491144441101",
      lane: "calcomanias",
      service: "calcos",
      description: "Calcomanías, logo del food truck La Birra",
      specs: "8 x 8 cm, 200 unidades, vinilo blanco mate",
      dimensions: "8 x 8 cm",
      quantity: "200",
      material: "vinilo blanco",
      urgency: "urgente",
      days: 1,
      photo: true,
      status: "en_produccion",
      notes: "Cortar con margen de 2 mm. Entregar en el puesto de San Telmo.",
      transcript: [
        "Hola, necesito calcos para el food truck",
        "Calcomanías, logo del food truck La Birra",
        "8 x 8 cm, 200 unidades, vinilo blanco mate",
        "Urgente, para mañana",
        "Te mando la foto del logo",
      ],
    },
    {
      code: "3D-1102",
      name: "Martín Quiroga",
      phone: "5491144441102",
      lane: "impresion_3d",
      service: "impresion_3d",
      description: "Impresión 3D, soporte de celular para el mostrador",
      specs: "12 cm de alto, 4 piezas, PLA negro",
      dimensions: "12 cm",
      quantity: "4",
      material: "PLA",
      urgency: "esta_semana",
      days: 4,
      photo: true,
      status: "aprobado",
      notes: "Probar encastre antes de pintar la base.",
      transcript: [
        "Buenas, quiero un soporte impreso",
        "Impresión 3D, soporte de celular para el mostrador",
        "12 cm de alto, 4 piezas, PLA negro",
        "Esta semana",
        "Ahí va la foto del modelo",
      ],
    },
    {
      code: "CAL-1103",
      name: "Sofía Benítez",
      phone: "5491144441103",
      lane: "calcomanias",
      service: "calcos",
      description: "Calcomanías, etiquetas para frascos de miel",
      specs: "5 cm redondas, 150 unidades, vinilo transparente",
      dimensions: "5 cm",
      quantity: "150",
      material: "transparente",
      urgency: "esta_semana",
      days: 6,
      photo: false,
      status: "nuevo",
      notes: "",
      transcript: [
        "Hola",
        "Calcomanías, etiquetas para frascos de miel",
        "5 cm redondas, 150 unidades, vinilo transparente",
        "Esta semana",
        "La mando después",
      ],
    },
    {
      code: "3D-1104",
      name: "Diego Álvarez",
      phone: "5491144441104",
      lane: "impresion_3d",
      service: "impresion_3d",
      description: "Impresión 3D, repuesto de manija para una moto",
      specs: "9 cm, 2 piezas, PETG negro",
      dimensions: "9 cm",
      quantity: "2",
      material: "PETG",
      urgency: "urgente",
      days: 0,
      photo: true,
      status: "nuevo",
      notes: "La manija original está partida. Trajo la pieza rota de referencia.",
      transcript: [
        "Se me rompió la manija de la moto",
        "Impresión 3D, repuesto de manija para una moto",
        "9 cm, 2 piezas, PETG negro",
        "Urgente, para hoy si se puede",
        "Foto de la pieza rota",
      ],
    },
    {
      code: "CAL-1105",
      name: "Camila Ríos",
      phone: "5491144441105",
      lane: "calcomanias",
      service: "vinilos",
      description: "Calcomanías, vinilo para la vidriera del local",
      specs: "80 x 40 cm, 1 unidad, vinilo de corte blanco",
      dimensions: "80 x 40 cm",
      quantity: "1",
      material: "corte",
      urgency: "esta_semana",
      days: 3,
      photo: true,
      status: "en_revision",
      notes: "Confirmar si el vidrio es hacia adentro o hacia afuera.",
      transcript: [
        "Quiero ploteo para la vidriera",
        "Calcomanías, vinilo para la vidriera del local",
        "80 x 40 cm, 1 unidad, vinilo de corte blanco",
        "Para el viernes",
        "Esta es la foto del diseño",
      ],
    },
    {
      code: "3D-1106",
      name: "Nicolás Paz",
      phone: "5491144441106",
      lane: "impresion_3d",
      service: "impresion_3d",
      description: "Impresión 3D, maceta geométrica para un regalo",
      specs: "10 x 10 cm, 3 piezas, PLA verde",
      dimensions: "10 x 10 cm",
      quantity: "3",
      material: "PLA",
      urgency: "flexible",
      days: 14,
      photo: true,
      status: "en_revision",
      notes: "",
      transcript: [
        "Busco unas macetas impresas",
        "Impresión 3D, maceta geométrica para un regalo",
        "10 x 10 cm, 3 piezas, PLA verde",
        "Flexible, cuando puedan",
        "Te paso una foto de referencia",
      ],
    },
    {
      code: "CAL-1107",
      name: "Valentina Gómez",
      phone: "5491144441107",
      lane: "calcomanias",
      service: "calcos",
      description: "Calcomanías, stickers para notebooks del estudio",
      specs: "6 cm, 40 unidades, vinilo holográfico",
      dimensions: "6 cm",
      quantity: "40",
      material: "holografico",
      urgency: "flexible",
      days: 16,
      photo: false,
      status: "nuevo",
      notes: "Pidió presupuesto y dijo que manda el logo más tarde.",
      transcript: [
        "Hola, hacen stickers?",
        "Calcomanías, stickers para notebooks del estudio",
        "6 cm, 40 unidades, vinilo holográfico",
        "Flexible",
        "La mando después",
      ],
    },
    {
      code: "3D-1108",
      name: "Julián Herrera",
      phone: "5491144441108",
      lane: "impresion_3d",
      service: "impresion_3d",
      description: "Impresión 3D, llaveros con el logo del club",
      specs: "4 cm, 30 piezas, PLA rojo",
      dimensions: "4 cm",
      quantity: "30",
      material: "PLA",
      urgency: "flexible",
      days: 18,
      photo: true,
      status: "listo",
      notes: "Listos en la caja de entregas.",
      transcript: [
        "Necesito llaveros para el club",
        "Impresión 3D, llaveros con el logo del club",
        "4 cm, 30 piezas, PLA rojo",
        "Sin apuro",
        "Foto del escudo",
      ],
    },
  ];

  for (const sample of samples) {
    let photoMediaId: string | null = null;
    if (sample.photo) {
      const fill = sample.lane === "calcomanias" ? "#f6d7c3" : "#d5ebe4";
      const accent = sample.lane === "calcomanias" ? "#c2410c" : "#0f6e6b";
      photoMediaId = await saveMedia(
        "image/svg+xml",
        svgCard(sample.code, sample.lane === "calcomanias" ? "Calcomanías" : "Impresión 3D", fill, accent),
      );
    }
    const brief = {
      ...emptyBrief(),
      lane: sample.lane,
      service: sample.service,
      description: sample.description,
      specsRaw: sample.specs,
      dimensions: sample.dimensions,
      quantity: sample.quantity,
      material: sample.material,
      urgency: sample.urgency,
      requestedDate: addDays(today, sample.days),
      deadlineRaw: sample.urgency === "urgente" ? "Urgente" : sample.urgency === "esta_semana" ? "Esta semana" : "Flexible",
      photoStatus: sample.photo ? ("adjunta" as const) : ("falta_foto" as const),
      photoMediaId,
      greeted: true,
    };
    const conversation = await createConversation({
      phone: sample.phone,
      customerName: sample.name,
      channel: "whatsapp",
      step: "completo",
      brief,
    });
    for (const line of sample.transcript) {
      await addMessage({ conversationId: conversation.id, direction: "inbound", body: line });
      await addMessage({
        conversationId: conversation.id,
        direction: "outbound",
        body: "Anotado, seguimos.",
      });
    }
    const now = new Date().toISOString();
    const order: OrderRecord = {
      id: newId("ord"),
      code: sample.code,
      conversationId: conversation.id,
      customerName: sample.name,
      customerPhone: sample.phone,
      lane: sample.lane,
      service: sample.service,
      description: sample.description,
      dimensions: sample.dimensions,
      quantity: sample.quantity,
      material: sample.material,
      specsRaw: sample.specs,
      urgency: sample.urgency,
      requestedDate: addDays(today, sample.days),
      deadlineRaw: brief.deadlineRaw ?? "",
      photoStatus: brief.photoStatus,
      photoMediaId,
      status: sample.status,
      priorityOverride: null,
      dateOverride: null,
      workshopNotes: sample.notes,
      source: "muestra",
      createdAt: now,
      updatedAt: now,
    };
    await insertOrder(order);
    await updateConversation(conversation.id, {
      step: "completo",
      brief,
      open: false,
      orderId: order.id,
      unclearDeadlineCount: 0,
    });
    await syncOrderToGoogle(order.id);
  }

  await bumpCounter();
}

/** Adds demo rows for services that the first sample set did not cover. */
export async function ensureServiceDemos(): Promise<void> {
  const { listOrderRecords } = await import("./store");
  const existing = new Set((await listOrderRecords()).map((order) => order.service));
  const today = todayInArgentina();
  const extras: Array<{
    code: string;
    service: WorkshopService;
    name: string;
    description: string;
    days: number;
  }> = [
    {
      code: "SUB-1201",
      service: "sublimacion",
      name: "Paula Méndez",
      description: "Sublimación de remeras para el equipo",
      days: 4,
    },
    {
      code: "EST-1202",
      service: "estampados",
      name: "Ramiro Sosa",
      description: "Estampado de buzos del club",
      days: 8,
    },
    {
      code: "LON-1203",
      service: "lonas",
      name: "Marina Costa",
      description: "Lona para el frente del local",
      days: 2,
    },
  ];

  for (const extra of extras) {
    if (existing.has(extra.service)) continue;
    const now = new Date().toISOString();
    const order: OrderRecord = {
      id: newId("ord"),
      code: extra.code,
      conversationId: null,
      customerName: extra.name,
      customerPhone: "5491144441200",
      lane: "calcomanias",
      service: extra.service,
      description: extra.description,
      dimensions: "",
      quantity: "",
      material: "",
      specsRaw: "Pedido de demostración",
      urgency: extra.days <= 2 ? "esta_semana" : "flexible",
      requestedDate: addDays(today, extra.days),
      deadlineRaw: "Demostración",
      photoStatus: "falta_foto",
      photoMediaId: null,
      status: "nuevo",
      priorityOverride: null,
      dateOverride: null,
      workshopNotes: "",
      source: "muestra",
      createdAt: now,
      updatedAt: now,
    };
    const { insertOrder } = await import("./store");
    await insertOrder(order);
    await syncOrderToGoogle(order.id);
  }
}

async function bumpCounter(): Promise<void> {
  const { sql } = await import("../lib/db");
  await sql("update order_counter set next_value = greatest(next_value, 1203) where id = 1");
}

/**
 * Demo chats need both window states visible, and every sample order needs a thread
 * so Semáforo can open the customer's chat.
 */
export async function ensureChatDemos(): Promise<void> {
  const { conversationForOrder } = await import("./chats");
  const { listOrderRecords } = await import("./store");
  const { sql } = await import("../lib/db");
  const orders = (await listOrderRecords()).filter((order) => order.source === "muestra");
  for (const order of orders) {
    if (!order.conversationId) await conversationForOrder(order.id);
  }

  const refreshed = (await listOrderRecords()).filter((order) => order.source === "muestra" && order.conversationId);
  const activeCodes = new Set(["CAL-1101", "3D-1102", "CAL-1103"]);
  const { addMessage, listMessages } = await import("./store");
  for (const order of refreshed) {
    const messages = await listMessages(order.conversationId!);
    if (messages.length === 0) {
      await addMessage({
        conversationId: order.conversationId!,
        direction: "inbound",
        body: order.description,
      });
    }
    if (order.photoMediaId) {
      await sql(
        `update messages
         set media_id = $2
         where id = (
           select id from messages
           where conversation_id = $1 and direction = 'inbound'
           order by created_at desc, id desc
           limit 1
         )
           and media_id is null`,
        [order.conversationId, order.photoMediaId],
      );
    }
    if (activeCodes.has(order.code)) {
      await sql(
        `update messages
         set created_at = now() - interval '2 hours'
         where conversation_id = $1 and direction = 'inbound'
           and id = (
             select id from messages
             where conversation_id = $1 and direction = 'inbound'
             order by created_at desc, id desc
             limit 1
           )`,
        [order.conversationId],
      );
    } else {
      await sql(
        `update messages
         set created_at = now() - interval '30 hours'
         where conversation_id = $1 and direction = 'inbound'`,
        [order.conversationId],
      );
    }
  }
}
