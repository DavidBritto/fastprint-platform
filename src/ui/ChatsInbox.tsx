"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { ChatMessage } from "../domain/types";

type ChatListItem = {
  id: string;
  phone: string;
  customerName: string;
  lastPreview: string;
  lastAt: string;
  botPaused: boolean;
  window: { active: boolean; label: string };
  orderCode: string | null;
};

type ChatThread = {
  conversation: {
    id: string;
    phone: string;
    customerName: string | null;
    botPaused: boolean;
  };
  messages: ChatMessage[];
  window: { active: boolean; label: string };
  order: { code: string; customerName: string } | null;
  template: {
    name: string;
    customerName: string;
    orderSummary: string;
    statusLabel: string;
  };
  live: boolean;
};

function formatWhen(iso: string): string {
  return new Intl.DateTimeFormat("es-AR", {
    timeZone: "America/Argentina/Buenos_Aires",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function ChatsInbox() {
  const router = useRouter();
  const params = useSearchParams();
  const requested = params.get("conversation");
  const orderId = params.get("order");
  const [chats, setChats] = useState<ChatListItem[]>([]);
  const [selected, setSelected] = useState<string | null>(requested);
  const [thread, setThread] = useState<ChatThread | null>(null);
  const [text, setText] = useState("");
  const [template, setTemplate] = useState({ customerName: "", orderSummary: "", statusLabel: "" });
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const threadRef = useRef<HTMLDivElement>(null);
  const appliedRequest = useRef<string | null>(requested);

  async function loadList() {
    const response = await fetch("/api/chats");
    if (!response.ok) throw new Error("No se pudieron cargar los chats");
    const data = (await response.json()) as { chats: ChatListItem[] };
    setChats(data.chats);
    return data.chats;
  }

  async function loadThread(id: string) {
    const response = await fetch(`/api/chats/${id}`);
    if (!response.ok) throw new Error("No se pudo abrir el chat");
    const data = (await response.json()) as ChatThread;
    setThread(data);
    setTemplate({
      customerName: data.template.customerName,
      orderSummary: data.template.orderSummary,
      statusLabel: data.template.statusLabel,
    });
  }

  useEffect(() => {
    let cancelled = false;
    async function boot() {
      try {
        let conversationId = requested;
        if (!conversationId && orderId) {
          const response = await fetch(`/api/chats?order=${encodeURIComponent(orderId)}`);
          if (response.ok) {
            const data = (await response.json()) as { conversationId: string };
            conversationId = data.conversationId;
            router.replace(`/chats?conversation=${encodeURIComponent(conversationId)}`);
          }
        }
        const list = await loadList();
        if (cancelled) return;
        const mobile = window.matchMedia("(max-width: 860px)").matches;
        const next = conversationId ?? (mobile ? null : list[0]?.id ?? null);
        setSelected(next);
        if (next) await loadThread(next);
      } catch (err: unknown) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Error");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void boot();
    return () => {
      cancelled = true;
    };
    // Load the inbox once. Later selection changes stay in local state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (requested === appliedRequest.current) return;
    appliedRequest.current = requested;
    if (!requested) {
      setSelected(null);
      setThread(null);
      return;
    }
    setSelected(requested);
    void loadThread(requested).catch((err: unknown) => setError(err instanceof Error ? err.message : "Error"));
  }, [requested]);

  useEffect(() => {
    const node = threadRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [thread?.messages.length, selected]);

  const current = useMemo(() => chats.find((chat) => chat.id === selected) ?? null, [chats, selected]);

  async function choose(id: string) {
    appliedRequest.current = id;
    setSelected(id);
    setNotice("");
    setError("");
    router.replace(`/chats?conversation=${encodeURIComponent(id)}`);
    await loadThread(id);
  }

  async function toggleBot() {
    if (!thread) return;
    const response = await fetch(`/api/chats/${thread.conversation.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ botPaused: !thread.conversation.botPaused }),
    });
    if (!response.ok) {
      setError("No se pudo cambiar el modo del bot");
      return;
    }
    const data = (await response.json()) as ChatThread;
    setThread(data);
    await loadList();
  }

  async function sendReply() {
    if (!thread || !text.trim()) return;
    setError("");
    const response = await fetch(`/api/chats/${thread.conversation.id}/reply`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text }),
    });
    const data = (await response.json()) as { error?: string; mode?: string; thread?: ChatThread };
    if (!response.ok || !data.thread) {
      setError(data.error || "No se pudo enviar el mensaje");
      return;
    }
    setText("");
    setThread(data.thread);
    setNotice(data.mode === "enviado" ? "Mensaje enviado por WhatsApp." : "Mensaje guardado en modo demostración.");
    await loadList();
  }

  async function sendTemplate() {
    if (!thread) return;
    setError("");
    const response = await fetch(`/api/chats/${thread.conversation.id}/template`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(template),
    });
    const data = (await response.json()) as { error?: string; mode?: string; thread?: ChatThread };
    if (!response.ok || !data.thread) {
      setError(data.error || "No se pudo enviar la plantilla");
      return;
    }
    setThread(data.thread);
    setNotice(data.mode === "enviado" ? "Plantilla enviada por WhatsApp." : "Plantilla guardada en modo demostración.");
    await loadList();
  }

  return (
    <div className={`inbox ${selected ? "has-thread" : ""}`}>
      <aside className="inbox-list">
        <div className="inbox-head">
          <h1>Chats</h1>
          <p>Respuestas manuales de WhatsApp</p>
        </div>
        {loading ? <p className="note">Cargando chats…</p> : null}
        {chats.map((chat) => (
          <button
            key={chat.id}
            className={`chat-row ${chat.id === selected ? "active" : ""}`}
            onClick={() => void choose(chat.id)}
          >
            <span className="chat-row-top">
              <strong>{chat.customerName}</strong>
              <time>{formatWhen(chat.lastAt)}</time>
            </span>
            <span className="chat-phone">{chat.phone}</span>
            <span className="chat-preview">{chat.lastPreview}</span>
            <span className="chat-badges">
              <span className={`mode-badge ${chat.botPaused ? "manual" : "bot"}`}>{chat.botPaused ? "Manual" : "Bot"}</span>
              <span className={`window-badge ${chat.window.active ? "open" : "closed"}`}>{chat.window.label}</span>
            </span>
          </button>
        ))}
      </aside>
      <section className="inbox-thread">
        {thread ? (
          <>
            <header className="thread-head">
              <button
                className="btn back-chats"
                type="button"
                onClick={() => {
                  appliedRequest.current = null;
                  setSelected(null);
                  setThread(null);
                  router.replace("/chats");
                }}
              >
                Volver
              </button>
              <div>
                <strong>{thread.conversation.customerName || current?.customerName || thread.conversation.phone}</strong>
                <div className="meta">
                  {thread.conversation.phone}
                  {thread.order ? ` · ${thread.order.code}` : ""}
                </div>
              </div>
              <button className={`btn ${thread.conversation.botPaused ? "primary" : ""}`} type="button" onClick={() => void toggleBot()}>
                {thread.conversation.botPaused ? "Reanudar bot" : "Pausar bot / Tomar chat"}
              </button>
            </header>
            <div className="chat thread-messages" ref={threadRef}>
              {thread.messages.map((message) => (
                <div key={message.id} className={`bubble ${message.direction === "inbound" ? "in" : "out"}`}>
                  {message.mediaId ? (
                    <img className="chat-thumb" src={`/api/media/${message.mediaId}`} alt="Foto de referencia" />
                  ) : null}
                  <div>{message.body}</div>
                </div>
              ))}
            </div>
            {error ? <p className="status-warn">{error}</p> : null}
            {notice ? <p className="status-ok">{notice}</p> : null}
            {thread.window.active ? (
              <form
                className="reply-box"
                onSubmit={(event) => {
                  event.preventDefault();
                  void sendReply();
                }}
              >
                <textarea
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  rows={3}
                  placeholder="Escribí la respuesta para el cliente"
                />
                <button className="btn primary" type="submit">
                  Enviar
                </button>
              </form>
            ) : (
              <div className="template-box">
                <div className="template-fields">
                  <p className="status-warn">Fuera de 24h · Requiere plantilla. El texto libre queda deshabilitado.</p>
                  <p className="note">Plantilla {thread.template.name}</p>
                  <label>
                    {"{{1}}"} Cliente
                    <input value={template.customerName} onChange={(event) => setTemplate({ ...template, customerName: event.target.value })} />
                  </label>
                  <label>
                    {"{{2}}"} Pedido
                    <input value={template.orderSummary} onChange={(event) => setTemplate({ ...template, orderSummary: event.target.value })} />
                  </label>
                  <label>
                    {"{{3}}"} Estado
                    <input value={template.statusLabel} onChange={(event) => setTemplate({ ...template, statusLabel: event.target.value })} />
                  </label>
                </div>
                <button className="btn primary" type="button" onClick={() => void sendTemplate()}>
                  Enviar plantilla actualizacion_pedido_taller
                </button>
              </div>
            )}
          </>
        ) : (
          <p className="note">{loading ? "Cargando chat…" : "Elegí un chat de la lista."}</p>
        )}
      </section>
    </div>
  );
}
