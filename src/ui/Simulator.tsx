"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { ChatMessage } from "../domain/types";

export function Simulator() {
  const [phone, setPhone] = useState("5491100000099");
  const [name, setName] = useState("Cliente de prueba");
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [orderId, setOrderId] = useState<string | null>(null);
  const [orderCode, setOrderCode] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const chatRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const chat = chatRef.current;
    if (!chat) return;
    const scrollToEnd = () => {
      chat.scrollTop = chat.scrollHeight;
    };
    scrollToEnd();
    const frame = requestAnimationFrame(scrollToEnd);
    const images = [...chat.querySelectorAll("img")];
    for (const image of images) image.addEventListener("load", scrollToEnd);
    const timer = window.setTimeout(scrollToEnd, 250);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      for (const image of images) image.removeEventListener("load", scrollToEnd);
    };
  }, [messages]);

  async function refresh() {
    const response = await fetch(`/api/simulator?phone=${encodeURIComponent(phone)}`);
    if (!response.ok) return;
    const data = (await response.json()) as { messages: ChatMessage[] };
    setMessages(data.messages);
  }

  useEffect(() => {
    refresh().catch(() => undefined);
  }, [phone]);

  async function send() {
    setSending(true);
    setError("");
    const form = new FormData();
    form.set("phone", phone);
    form.set("name", name);
    form.set("text", text);
    if (photo) form.set("photo", photo);
    const response = await fetch("/api/simulator", { method: "POST", body: form });
    const data = (await response.json()) as {
      error?: string;
      messages?: ChatMessage[];
      order?: { id: string; code: string } | null;
    };
    setSending(false);
    if (!response.ok) {
      setError(data.error ?? "No se pudo enviar");
      return;
    }
    setMessages(data.messages ?? []);
    setText("");
    setPhoto(null);
    if (fileRef.current) fileRef.current.value = "";
    if (data.order) {
      setOrderId(data.order.id);
      setOrderCode(data.order.code);
    }
  }

  return (
    <>
      <section className="hero">
        <div>
          <h1>Simulador de WhatsApp</h1>
          <p>Usa el mismo ingreso que el webhook. Podés adjuntar una foto real y el pedido aparece en el calendario.</p>
        </div>
      </section>
      <div className="sim">
        <section className="panel form-grid">
          <label>
            Nombre
            <input value={name} onChange={(event) => setName(event.target.value)} />
          </label>
          <label>
            Teléfono
            <input value={phone} onChange={(event) => setPhone(event.target.value)} />
          </label>
          <p className="note">
            Probá: “Calcos, logo para el local”, “Vinilos, ploteo de vidriera”, “Sublimación, remeras del equipo” o “Impresión 3D, un soporte”. Después medidas, “urgente”, y al final la foto o “la mando después”.
          </p>
          {orderId ? (
            <p>
              Pedido creado: <Link href={`/pedidos/${orderId}`}>{orderCode}</Link>
            </p>
          ) : null}
          {error ? <p className="status-warn">{error}</p> : null}
        </section>
        <section className="phone">
          <header>
            <strong>{name}</strong>
            <div>en línea · taller</div>
          </header>
          <div className="chat" ref={chatRef}>
            {messages.length === 0 ? <div className="bubble in">Escribí hola para empezar.</div> : null}
            {messages.map((message) => (
              <div key={message.id} className={`bubble ${message.direction === "inbound" ? "out" : "in"}`}>
                {message.mediaId ? <img className="photo" src={`/api/media/${message.mediaId}`} alt="Foto enviada" /> : null}
                {message.body}
              </div>
            ))}
          </div>
          <div className="composer">
            <input
              type="text"
              value={text}
              placeholder="Escribí un mensaje"
              onChange={(event) => setText(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") send();
              }}
            />
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={(event) => setPhoto(event.target.files?.[0] ?? null)}
            />
            <button className="btn primary" disabled={sending} onClick={send}>
              Enviar
            </button>
          </div>
        </section>
      </div>
    </>
  );
}
