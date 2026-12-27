"use client";

import { useEffect, useMemo, useState } from "react";
import type { OrderStatus } from "../domain/types";
import { Filters, matchesFilters, type FilterState } from "./Filters";
import { OrderCard } from "./OrderCard";
import type { OrderView } from "./types";

const EMPTY: FilterState = { service: "", priority: "", status: "", semaphore: "", query: "" };

export function Dashboard() {
  const [orders, setOrders] = useState<OrderView[]>([]);
  const [filters, setFilters] = useState<FilterState>(EMPTY);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);

  async function load() {
    const response = await fetch("/api/orders");
    if (!response.ok) throw new Error("No se pudieron cargar los pedidos");
    const data = (await response.json()) as { orders: OrderView[] };
    setOrders(data.orders);
  }

  useEffect(() => {
    load()
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Error"))
      .finally(() => setLoading(false));
  }, []);

  async function updateStatus(id: string, status: OrderStatus) {
    setNotice("");
    const response = await fetch(`/api/orders/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (!response.ok) {
      setError("No se pudo actualizar el estado");
      return;
    }
    const data = (await response.json()) as { notice?: string };
    if (data.notice === "simulacion") {
      setNotice("Estado actualizado. El aviso por WhatsApp queda para cuando esté conectada la API.");
    } else if (data.notice === "enviado") {
      setNotice("Estado actualizado y aviso enviado por WhatsApp.");
    } else {
      setNotice("Estado actualizado.");
    }
    await load();
  }

  const visible = useMemo(() => orders.filter((order) => matchesFilters(order, filters)), [orders, filters]);
  const counts = {
    todos: orders.length,
    rojo: orders.filter((order) => order.semaphore.level === "rojo").length,
    amarillo: orders.filter((order) => order.semaphore.level === "amarillo").length,
    verde: orders.filter((order) => order.semaphore.level === "verde").length,
  };

  return (
    <>
      <section className="hero compact">
        <div>
          <h1>Semáforo de pedidos</h1>
          <p className="legend" title="El color sale de la fecha de entrega.">
            Rojo = atrasado o vence hoy · Amarillo = 24–48 hs · Verde = más de 48 hs
          </p>
        </div>
      </section>
      <Filters value={filters} onChange={setFilters} counts={counts} />
      {error ? <p className="status-warn">{error}</p> : null}
      {notice ? <p className="status-ok">{notice}</p> : null}
      {loading ? <p className="note">Cargando pedidos…</p> : null}
      <div className="grid">
        {visible.map((order) => (
          <OrderCard key={order.id} order={order} onStatusChange={updateStatus} />
        ))}
      </div>
    </>
  );
}
