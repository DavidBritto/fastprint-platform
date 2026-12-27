"use client";

import { useEffect, useState } from "react";
import { formatLongDate } from "../domain/dates";
import Link from "next/link";
import { ORDER_STATUSES, photoLabel, PRIORITY_BANDS, priorityLabel, serviceLabel, statusLabel, urgencyLabel } from "../domain/types";
import { TrafficLight } from "./TrafficLight";
import type { OrderDetailResponse, OrderView } from "./types";

export function OrderDetail({ id }: { id: string }) {
  const [data, setData] = useState<OrderDetailResponse | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [syncNote, setSyncNote] = useState("");

  async function load() {
    const response = await fetch(`/api/orders/${id}`);
    if (!response.ok) throw new Error("No se pudo abrir el pedido");
    setData((await response.json()) as OrderDetailResponse);
  }

  useEffect(() => {
    load().catch((err: unknown) => setError(err instanceof Error ? err.message : "Error"));
  }, [id]);

  async function save(patch: Record<string, string | null>) {
    setSaving(true);
    const response = await fetch(`/api/orders/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(patch),
    });
    setSaving(false);
    if (!response.ok) {
      setError("No se pudo guardar el cambio");
      return;
    }
    await load();
  }

  async function syncGoogle() {
    setSaving(true);
    const response = await fetch(`/api/orders/${id}/sync`, { method: "POST" });
    setSaving(false);
    if (!response.ok) {
      setError("No se pudo sincronizar");
      return;
    }
    const payload = (await response.json()) as { google?: { mode?: string; syncedAt?: string | null } };
    setSyncNote(
      payload.google?.mode === "google"
        ? "Listo, el pedido quedó en Drive, Docs y Calendar."
        : "Vista previa actualizada. Google todavía no está conectado.",
    );
    await load();
  }

  if (error) return <p>{error}</p>;
  if (!data) return <p>Cargando pedido…</p>;
  const order: OrderView = data.order;

  return (
    <>
      <section className="hero">
        <div>
          <h1>{order.code}</h1>
          <p>
            {order.customerName} · {order.customerPhone}
            {order.source === "muestra" ? <span className="demo-badge">Dato de demostración</span> : null}
          </p>
        </div>
        <TrafficLight semaphore={order.semaphore} large />
      </section>
      <div className="detail">
        <section className="panel">
          <h2>Brief documentado</h2>
          <p><span className={`lane ${order.service}`}>{serviceLabel(order.service)}</span>{order.description}</p>
          <p><strong>Medidas, cantidad y material:</strong> {order.specsRaw}</p>
          <p><strong>Urgencia:</strong> {urgencyLabel(order.urgency)} · {order.deadlineRaw}</p>
          <p><strong>Entrega:</strong> {formatLongDate(order.targetDate)}</p>
          <p><strong>Foto:</strong> {photoLabel(order.photoStatus)}</p>
          <p><strong>Semáforo:</strong> {order.semaphore.label}. {order.semaphore.reason}</p>
          <p><strong>Prioridad:</strong> {order.priorityExplanation}</p>
          <div className="order-links">
            {order.links?.photo ? (
              <a href={order.links.photo} target={order.links.photoKind === "drive" ? "_blank" : undefined} rel="noreferrer">
                {order.links.photoKind === "drive" ? "Foto en Drive" : "Foto de referencia"}
              </a>
            ) : (
              <span>Sin foto</span>
            )}
            <a href={order.links?.sheet ?? `/pedidos/${order.id}`} target={order.links?.sheetKind === "docs" ? "_blank" : undefined} rel="noreferrer">
              {order.links?.sheetKind === "docs" ? "Ficha en Docs" : "Ficha del pedido"}
            </a>
            <a
              href={order.links?.calendar ?? "/calendario"}
              target={order.links?.calendarKind === "calendar" ? "_blank" : undefined}
              rel="noreferrer"
            >
              {order.links?.calendarKind === "calendar" ? "Entrega en Calendar" : "Ver en el calendario"}
            </a>
            {order.conversationId ? (
              <Link href={`/chats?conversation=${encodeURIComponent(order.conversationId)}`}>Abrir chat</Link>
            ) : (
              <Link href={`/chats?order=${encodeURIComponent(order.id)}`}>Abrir chat</Link>
            )}
          </div>
          {order.photoMediaId ? (
            <img className="photo" src={`/api/media/${order.photoMediaId}`} alt={`Foto de ejemplo de ${order.code}`} />
          ) : (
            <p className="note">Todavía no hay foto de ejemplo.</p>
          )}
        </section>
        <section className="panel">
          <h2>Controles del taller</h2>
          <div className="form-grid">
            <label>
              Estado
              <select value={order.status} onChange={(event) => save({ status: event.target.value })}>
                {ORDER_STATUSES.map((status) => (
                  <option key={status} value={status}>{statusLabel(status)}</option>
                ))}
              </select>
            </label>
            <label>
              Prioridad manual
              <select
                value={order.priorityOverride ?? ""}
                onChange={(event) => save({ priorityOverride: event.target.value || null })}
              >
                <option value="">Según el cálculo</option>
                {PRIORITY_BANDS.map((band) => (
                  <option key={band} value={band}>{priorityLabel(band)}</option>
                ))}
              </select>
            </label>
            <label>
              Fecha de entrega
              <input
                type="date"
                value={order.dateOverride ?? order.requestedDate}
                onChange={(event) => save({ dateOverride: event.target.value })}
              />
            </label>
            <label>
              Notas del taller
              <textarea
                defaultValue={order.workshopNotes}
                rows={4}
                onBlur={(event) => save({ workshopNotes: event.target.value })}
              />
            </label>
            <button className="btn primary" disabled={saving} onClick={syncGoogle}>
              Sincronizar con Google
            </button>
            {syncNote ? <p className="status-ok">{syncNote}</p> : null}
          </div>
        </section>
      </div>
      <div className="detail" style={{ marginTop: 16 }}>
        <section className="panel">
          <h2>Conversación de WhatsApp</h2>
          <div className="chat">
            {data.messages.map((message) => (
              <div key={message.id} className={`bubble ${message.direction === "inbound" ? "in" : "out"}`}>
                {message.body}
              </div>
            ))}
          </div>
        </section>
        <section className="panel">
          <h2>Google Drive, Docs y Calendar</h2>
          {data.google ? (
            <>
              <p className={data.google.status === "error" ? "status-warn" : "status-ok"}>
                {data.google.mode === "google"
                  ? "Sincronizado con Google"
                  : "Vista previa local: Google todavía no está conectado"}
              </p>
              {data.google.lastError ? <p className="status-warn">{data.google.lastError}</p> : null}
              <p className="note">
                {data.google.docUrl ? <a href={data.google.docUrl}>Abrir brief en Docs</a> : "El brief queda abajo hasta conectar Google."}
                {data.google.photoUrl ? <> · <a href={data.google.photoUrl}>Foto en Drive</a></> : null}
                {data.google.eventUrl ? <> · <a href={data.google.eventUrl}>Evento en Calendar</a></> : null}
              </p>
              <div className="preview">{data.google.briefPreview}</div>
            </>
          ) : (
            <p>Todavía no hay vista previa.</p>
          )}
        </section>
      </div>
    </>
  );
}
