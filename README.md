# Fast Print Gráficas — Plataforma WhatsApp Cloud API

Plataforma de **FAST PRINT GRÁFICAS** para atender por WhatsApp Cloud API y gestionar el taller: semáforo de pedidos, chats en vivo con pausa del bot y ventana de 24 horas, y un calculador de costos todavía pendiente.

El panel de este repositorio ya recibe mensajes, documenta el pedido y muestra el trabajo del taller. El flujo híbrido con **n8n**, un **LLM** y un **documento de FAQs** está planificado y en iteración: todavía no hay workflows de n8n versionados acá.

Servicios: calcos, vinilos / ploteos, impresión 3D, sublimación, estampados y lonas. Instagram: [@fastprintgraficas](https://www.instagram.com/fastprintgraficas/) y [@fastprint_3d](https://www.instagram.com/fastprint_3d/).

## Qué incluye

- **WhatsApp Cloud API (Meta):** webhook entrante y Graph API saliente. El texto libre se usa dentro de la ventana de 24 horas. Fuera de esa ventana, el panel envía la plantilla `actualizacion_pedido_taller`.
- **Semáforo de pedidos:** rojo si está atrasado, vence hoy o el cliente lo marcó urgente; amarillo entre 24 y 48 horas; verde si faltan más de 48 horas.
- **Chats en vivo:** bandeja con botón flotante de WhatsApp, pausa del bot (`Bot` / `Manual`) y respuesta manual o plantilla según la ventana de 24 horas.
- **Modo demo:** si faltan credenciales, el simulador y los chats de muestra guardan los mensajes sin llamar a Meta ni a Google.
- **Calculador de costos:** pantalla pendiente. Lista los servicios y todavía no calcula precios.

## Arquitectura híbrida

```mermaid
flowchart TB
  Cliente["Cliente en WhatsApp"]

  subgraph meta ["WhatsApp Cloud API de Meta"]
    WebhookMeta["Webhook entrante"]
    Graph["Graph API saliente<br/>texto libre en ventana de 24 h<br/>plantilla actualizacion_pedido_taller fuera de 24 h"]
  end

  subgraph n8n ["n8n: flujo híbrido planificado / en iteración"]
    Trigger["WhatsApp Trigger"]
    Faq["LLM con API gratuita<br/>y documento de FAQs"]
    Pedido["Toma de pedido<br/>3 o 4 preguntas y foto de referencia"]
    DriveN["Google Drive<br/>foto de referencia"]
    DocsN["Google Docs<br/>ficha del pedido"]
    CalN["Google Calendar<br/>fecha de entrega"]
    SyncN["Sincroniza pedidos y mensajes<br/>con el panel"]
    Flag["Respeta Bot activo<br/>vs Manual / Tomar chat"]
  end

  subgraph panel ["Panel web Fast Print Gráficas: este repo, implementado"]
    Hook["GET y POST /api/webhook/whatsapp"]
    Bot["Bot de ingreso actual<br/>src/server/intake-service.ts"]
    Semaforo["Semáforo de pedidos"]
    Chats["Chats en vivo<br/>bandeja con Bot / Manual<br/>botón flotante de WhatsApp"]
    Demo["Modo demo y variables de entorno"]
    Calc["Calculador de costos<br/>pendiente"]
  end

  Cliente --> WebhookMeta
  WebhookMeta -.->|planificado| Trigger
  WebhookMeta -->|implementado hoy| Hook
  Trigger --> Flag
  Flag -->|consulta frecuente| Faq
  Flag -->|pedido| Pedido
  Pedido --> DriveN
  Pedido --> DocsN
  Pedido --> CalN
  Faq --> SyncN
  Pedido --> SyncN
  SyncN --> Semaforo
  SyncN --> Chats
  Hook --> Bot
  Bot --> Semaforo
  Bot --> Chats
  Chats --> Graph
  Bot --> Graph
  Graph --> Cliente
  Demo --> Chats
  Semaforo --- Calc
```

Hoy el webhook de Meta llega a este repo. El diagrama marca con línea punteada el camino previsto hacia n8n. El detalle, incluido qué está implementado y qué se mueve al flujo híbrido, está en [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Stack

- Next.js 15, React 19 y TypeScript
- PGlite en desarrollo local y Postgres cuando hay `DATABASE_URL`
- WhatsApp Cloud API, Graph API `v21.0`
- Google Drive, Google Docs y Google Calendar, con vista previa local si no hay credenciales
- Vitest para las pruebas

## Estructura

```text
app/                      páginas y rutas HTTP
  api/webhook/whatsapp/   webhook de Meta
  api/chats/              bandeja, pausa del bot, respuesta y plantilla
  api/orders/             pedidos, detalle y sync con Google
  api/simulator/          ingreso de prueba sin Meta
  api/config/             estado de WhatsApp y Google, sin secretos
  api/media/              fotos guardadas
  chats/                  bandeja de Chats en vivo
  calculador/             calculador pendiente
  calendario/             calendario de entregas
  simulador/              simulador de WhatsApp
  configuracion/          estado de conexiones
  pedidos/                detalle de un pedido
src/domain/               ingreso, semáforo, ventana de 24 h y plantilla
src/server/               WhatsApp, chats, persistencia y Google
src/ui/                   panel, chats, semáforo y simulador
migrations/               esquema SQL
docs/ARCHITECTURE.md      arquitectura híbrida y archivos reales
.env.example              nombres de variables, sin valores
```

## Variables de entorno

Copiá `.env.example` a `.env` y completá solo en tu máquina. El repositorio no incluye valores. Si una variable de WhatsApp o Google queda vacía, la app sigue en modo demo.

| Variable | Para qué se usa |
| --- | --- |
| `WHATSAPP_ACCESS_TOKEN` | Descargar media y enviar mensajes por Graph API |
| `WHATSAPP_PHONE_NUMBER_ID` | Número emisor en Graph API |
| `WHATSAPP_APP_SECRET` | Firma `x-hub-signature-256` del webhook |
| `WHATSAPP_WEBHOOK_VERIFY_TOKEN` | Verificación `GET` del webhook |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | Cuenta de servicio de Google |
| `GOOGLE_CLIENT_ID` | OAuth de Google, si no hay cuenta de servicio |
| `GOOGLE_CLIENT_SECRET` | OAuth de Google |
| `GOOGLE_REFRESH_TOKEN` | OAuth de Google |
| `GOOGLE_DRIVE_FOLDER_ID` | Carpeta de fotos y fichas |
| `GOOGLE_CALENDAR_ID` | Calendario de entregas |
| `DATABASE_URL` | Postgres |
| `DATABASE_URL_UNPOOLED` | Migraciones, si está definida |

`CURSOR_APP_ID` la define el entorno publicado. No forma parte de `.env.example`.

## Desarrollo local

```bash
npm install
cp .env.example .env
npm run dev
```

La app queda en `http://127.0.0.1:3000`. Sin `DATABASE_URL`, los datos locales viven en `.pglite/`.

```bash
npm run typecheck
npm test
npm run build
npm start
```

## Pruebas

`npm test` corre Vitest sobre el ingreso, el semáforo, la plantilla, el webhook, la ventana de 24 horas y la bandeja de chats. Las pruebas usan una base en memoria y no llaman a Meta.

## Pendientes

- Flujo híbrido en n8n: `WhatsApp Trigger`, LLM con API gratuita y documento de FAQs, toma de pedido, Google Drive, Docs y Calendar, y sync con el panel respetando Bot activo vs Manual.
- Calculador de costos: hoy solo muestra el alcance y los servicios.
- Conectar credenciales reales de WhatsApp Cloud API y Google cuando el taller las tenga. Hasta entonces el panel funciona en modo demo.
