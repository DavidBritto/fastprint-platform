"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatShortDate } from "../domain/dates";
import { ORDER_STATUSES, statusLabel, type OrderStatus } from "../domain/types";
import type { OrderView } from "./types";

function nextStatus(status: OrderStatus): OrderStatus | null {
  const index = ORDER_STATUSES.indexOf(status);
  if (index < 0 || index >= ORDER_STATUSES.length - 1) return null;
  return ORDER_STATUSES[index + 1];
}

function shortTitle(description: string): string {
  const clean = description.replace(/\s+/g, " ").trim();
  return clean.length > 72 ? `${clean.slice(0, 69)}…` : clean;
}

export function OrderCard({
  order,
  onStatusChange,
}: {
  order: OrderView;
  onStatusChange?: (id: string, status: OrderStatus) => void;
}) {
  const router = useRouter();
  const advance = nextStatus(order.status);

  async function openChat() {
    if (order.conversationId) {
      router.push(`/chats?conversation=${encodeURIComponent(order.conversationId)}`);
      return;
    }
    const response = await fetch(`/api/chats?order=${encodeURIComponent(order.id)}`);
    if (!response.ok) return;
    const data = (await response.json()) as { conversationId: string };
    router.push(`/chats?conversation=${encodeURIComponent(data.conversationId)}`);
  }

  return (
    <article className="card order-card">
      <span className={`dot ${order.semaphore.level}`} title={order.semaphore.reason} aria-label={order.semaphore.shortLabel} />
      <div className="order-main">
        <div className="order-title">
          <Link href={`/pedidos/${order.id}`}>
            <strong>{order.customerName}</strong>
          </Link>
          {order.demo ? <span className="demo-badge">Demo</span> : null}
        </div>
        <div className="order-job">{shortTitle(order.description)}</div>
        <div className="meta">Entrega {formatShortDate(order.targetDate)}</div>
      </div>
      <div className="order-side">
        <span className={`status-pill ${order.status}`}>{statusLabel(order.status)}</span>
        <div className="order-actions">
          <button className="btn" type="button" onClick={() => void openChat()}>
            Abrir chat
          </button>
          {onStatusChange && advance ? (
            <button className="btn primary" type="button" onClick={() => onStatusChange(order.id, advance)}>
              Avanzar
            </button>
          ) : null}
        </div>
      </div>
    </article>
  );
}
