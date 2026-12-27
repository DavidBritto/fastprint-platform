"use client";

import { useEffect, useMemo, useState } from "react";
import { formatLongDate } from "../domain/dates";
import { Filters, matchesFilters, type FilterState } from "./Filters";
import { OrderCard } from "./OrderCard";
import type { OrderView } from "./types";

const EMPTY: FilterState = { service: "", priority: "", status: "", semaphore: "", query: "" };

export function CalendarBoard() {
  const [orders, setOrders] = useState<OrderView[]>([]);
  const [filters, setFilters] = useState<FilterState>(EMPTY);
  const [view, setView] = useState<"calendario" | "cola">("calendario");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/orders")
      .then((response) => response.json())
      .then((data: { orders: OrderView[] }) => setOrders(data.orders))
      .finally(() => setLoading(false));
  }, []);

  const visible = useMemo(() => orders.filter((order) => matchesFilters(order, filters)), [orders, filters]);
  const groups = useMemo(() => {
    const map = new Map<string, OrderView[]>();
    for (const order of visible) {
      const list = map.get(order.targetDate) ?? [];
      list.push(order);
      map.set(order.targetDate, list);
    }
    return [...map.entries()].sort(([a], [b]) => (a < b ? -1 : 1));
  }, [visible]);

  return (
    <>
      <section className="hero">
        <div>
          <h1>Calendario de prioridad</h1>
          <p>Rojo vence hoy o está atrasado, amarillo cae en 24–48 horas y verde tiene más de 48 horas.</p>
        </div>
        <div className="filters">
          <button className={`chip ${view === "calendario" ? "active" : ""}`} onClick={() => setView("calendario")}>
            Por fecha
          </button>
          <button className={`chip ${view === "cola" ? "active" : ""}`} onClick={() => setView("cola")}>
            Cola priorizada
          </button>
        </div>
      </section>
      <Filters
        value={filters}
        onChange={setFilters}
        counts={{
          todos: orders.length,
          rojo: orders.filter((order) => order.semaphore.level === "rojo").length,
          amarillo: orders.filter((order) => order.semaphore.level === "amarillo").length,
          verde: orders.filter((order) => order.semaphore.level === "verde").length,
        }}
      />
      {loading ? <p className="note">Cargando pedidos…</p> : null}
      {view === "cola" ? (
        <div className="grid">
          {visible.map((order) => (
            <OrderCard key={order.id} order={order} />
          ))}
        </div>
      ) : (
        groups.map(([date, items]) => (
          <section className="day-group" key={date}>
            <h2>{formatLongDate(date)}</h2>
            <div className="grid">
              {items.map((order) => (
                <OrderCard key={order.id} order={order} />
              ))}
            </div>
          </section>
        ))
      )}
    </>
  );
}
