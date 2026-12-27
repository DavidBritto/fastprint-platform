"use client";

import { useEffect, useRef, useState } from "react";
import type { SemaphoreLevel } from "../domain/semaphore";
import type { OrderStatus, PriorityBand, WorkshopService } from "../domain/types";
import { ORDER_STATUSES, WORKSHOP_SERVICES, serviceLabel, statusLabel } from "../domain/types";

export type FilterState = {
  service: "" | WorkshopService;
  priority: "" | PriorityBand;
  status: "" | OrderStatus;
  semaphore: "" | SemaphoreLevel;
  query: string;
};

export function Filters({
  value,
  onChange,
  counts,
}: {
  value: FilterState;
  onChange: (next: FilterState) => void;
  counts: { todos: number; rojo: number; amarillo: number; verde: number };
}) {
  const [open, setOpen] = useState(false);
  const extraActive = Boolean(value.service || value.status);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointer(event: MouseEvent) {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onPointer);
    return () => document.removeEventListener("mousedown", onPointer);
  }, [open]);

  return (
    <div className="semaforo-toolbar">
      <div className="filters">
        <button className={`chip ${value.semaphore === "" ? "active" : ""}`} onClick={() => onChange({ ...value, semaphore: "" })}>
          Todos <span className="count">{counts.todos}</span>
        </button>
        <button className={`chip rojo ${value.semaphore === "rojo" ? "active" : ""}`} onClick={() => onChange({ ...value, semaphore: "rojo" })}>
          Rojo · Urgente <span className="count">{counts.rojo}</span>
        </button>
        <button className={`chip amarillo ${value.semaphore === "amarillo" ? "active" : ""}`} onClick={() => onChange({ ...value, semaphore: "amarillo" })}>
          Amarillo · Próximo <span className="count">{counts.amarillo}</span>
        </button>
        <button className={`chip verde ${value.semaphore === "verde" ? "active" : ""}`} onClick={() => onChange({ ...value, semaphore: "verde" })}>
          Verde · Al día <span className="count">{counts.verde}</span>
        </button>
      </div>
      <div className="toolbar-tools">
        <input
          className="search-input"
          type="search"
          value={value.query}
          placeholder="Buscar cliente o pedido"
          aria-label="Buscar cliente o pedido"
          onChange={(event) => onChange({ ...value, query: event.target.value })}
        />
        <div className="more-filters" ref={box}>
          <button className={`chip subtle ${extraActive ? "active" : ""}`} onClick={() => setOpen((current) => !current)} aria-expanded={open}>
            Más filtros
          </button>
          {open ? (
            <div className="filter-pop">
              <label>
                Servicio
                <select
                  value={value.service}
                  onChange={(event) => onChange({ ...value, service: event.target.value as FilterState["service"] })}
                >
                  <option value="">Todos los servicios</option>
                  {WORKSHOP_SERVICES.map((service) => (
                    <option key={service} value={service}>
                      {serviceLabel(service)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Estado
                <select
                  value={value.status}
                  onChange={(event) => onChange({ ...value, status: event.target.value as FilterState["status"] })}
                >
                  <option value="">Todo estado</option>
                  {ORDER_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {statusLabel(status)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function matchesFilters(
  order: {
    customerName: string;
    customerPhone: string;
    code: string;
    description: string;
    service: WorkshopService;
    priorityBand: PriorityBand;
    status: OrderStatus;
    semaphore: { level: SemaphoreLevel };
  },
  filters: FilterState,
): boolean {
  if (filters.service && order.service !== filters.service) return false;
  if (filters.priority && order.priorityBand !== filters.priority) return false;
  if (filters.status && order.status !== filters.status) return false;
  if (filters.semaphore && order.semaphore.level !== filters.semaphore) return false;
  const query = filters.query.trim().toLowerCase();
  if (!query) return true;
  const haystack = `${order.customerName} ${order.customerPhone} ${order.code} ${order.description}`.toLowerCase();
  return haystack.includes(query);
}
