"use client";

import { useEffect, useState } from "react";

type ConfigResponse = {
  webhookUrl: string;
  webhookPath: string;
  whatsapp: {
    accessToken: boolean;
    phoneNumberId: boolean;
    appSecret: boolean;
    verifyToken: boolean;
    live: boolean;
    localVerifyToken: string | null;
  };
  google: {
    mode: string;
    driveFolder: boolean;
    calendar: boolean;
    live: boolean;
  };
};

function flag(ok: boolean, yes: string, no: string) {
  return <span className={ok ? "status-ok" : "status-warn"}>{ok ? yes : no}</span>;
}

export function ConfigPanel() {
  const [config, setConfig] = useState<ConfigResponse | null>(null);

  useEffect(() => {
    fetch("/api/config")
      .then((response) => response.json())
      .then((data: ConfigResponse) => setConfig(data));
  }, []);

  if (!config) return <p>Cargando configuración…</p>;

  return (
    <>
      <section className="hero">
        <div>
          <h1>Configuración</h1>
          <p>Mientras no estén las credenciales, el taller trabaja en modo simulación y con vista previa local de Google.</p>
        </div>
      </section>
      <div className="detail">
        <section className="panel">
          <h2>WhatsApp Cloud API</h2>
          <p>URL del webhook: <code>{config.webhookUrl}</code></p>
          <p>Suscripción de Meta: <code>messages</code></p>
          <p>
            Plantilla de aviso de estado: <code>actualizacion_pedido_taller</code> (<code>es_AR</code>).
            Variables: nombre del cliente, resumen del pedido y estado actual.
          </p>
          <p>Modo: {config.whatsapp.live ? flag(true, "Conectado", "") : flag(false, "", "Simulación")}</p>
          <ul>
            <li>WHATSAPP_ACCESS_TOKEN: {flag(config.whatsapp.accessToken, "configurado", "falta")}</li>
            <li>WHATSAPP_PHONE_NUMBER_ID: {flag(config.whatsapp.phoneNumberId, "configurado", "falta")}</li>
            <li>WHATSAPP_APP_SECRET: {flag(config.whatsapp.appSecret, "configurado", "hace falta para recibir mensajes reales")}</li>
            <li>WHATSAPP_WEBHOOK_VERIFY_TOKEN: {flag(config.whatsapp.verifyToken, "configurado", "se genera al publicar")}</li>
          </ul>
          {config.whatsapp.localVerifyToken ? (
            <p className="note">Token local de prueba: <code>{config.whatsapp.localVerifyToken}</code></p>
          ) : null}
          <ol>
            <li>En Meta for Developers, creá una app y sumá el producto WhatsApp.</li>
            <li>Copiá el token de acceso, el Phone number ID y el App secret a los secretos de la app.</li>
            <li>En Webhooks, pegá la URL de arriba y el verify token que aparece en Secretos.</li>
            <li>Suscribite al campo <code>messages</code>.</li>
            <li>Mandá un WhatsApp de prueba: el bot hace las preguntas y deja el pedido en el calendario.</li>
          </ol>
        </section>
        <section className="panel">
          <h2>Google Drive, Docs y Calendar</h2>
          <p>Modo: {config.google.live ? flag(true, "Sincronización real", "") : flag(false, "", "Vista previa local")}</p>
          <ul>
            <li>Credencial: {config.google.mode === "local" ? "sin configurar" : config.google.mode}</li>
            <li>GOOGLE_DRIVE_FOLDER_ID: {flag(config.google.driveFolder, "configurado", "falta")}</li>
            <li>GOOGLE_CALENDAR_ID: {flag(config.google.calendar, "configurado", "falta")}</li>
          </ul>
          <ol>
            <li>Creá una cuenta de servicio en Google Cloud y habilitá Drive, Docs y Calendar.</li>
            <li>Guardá el JSON completo en el secreto GOOGLE_SERVICE_ACCOUNT_JSON. También sirve OAuth con GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET y GOOGLE_REFRESH_TOKEN.</li>
            <li>Compartí la carpeta del taller y el calendario con el mail de la cuenta de servicio.</li>
            <li>Cargá GOOGLE_DRIVE_FOLDER_ID y GOOGLE_CALENDAR_ID.</li>
            <li>En cada pedido, usá “Sincronizar con Google”. Sin credenciales, el botón igual arma la vista previa del brief.</li>
          </ol>
        </section>
      </div>
    </>
  );
}
