# Arquitectura híbrida de Fast Print Gráficas

Este documento separa lo que **ya está implementado en este repositorio** de lo que **pasa al flujo híbrido planificado en n8n**. n8n, el LLM y el documento de FAQs no están versionados acá: no hay workflows, nodos ni llamadas a un proveedor de modelo en el código actual.

## Mapa híbrido

```mermaid
flowchart TB
  Cliente["Cliente en WhatsApp"]

  subgraph meta ["WhatsApp Cloud API de Meta"]
    WebhookMeta["Webhook entrante"]
    Graph["Graph API saliente"]
    Libre["Mensaje libre<br/>ventana de 24 h"]
    Plantilla["Plantilla actualizacion_pedido_taller<br/>fuera de 24 h"]
    Libre --> Graph
    Plantilla --> Graph
  end

  subgraph n8n ["Planificado / en iteración: n8n"]
    Trigger["WhatsApp Trigger<br/>recibe el webhook de Meta"]
    Faq["LLM con API gratuita<br/>y documento de FAQs"]
    Toma["Toma de pedidos<br/>3 o 4 preguntas y foto"]
    DriveN["Google Drive<br/>guarda la foto"]
    DocsN["Google Docs<br/>crea la ficha"]
    CalN["Google Calendar<br/>agenda la entrega"]
    SyncN["Sincroniza pedidos y mensajes<br/>con el panel"]
    Flag["Bot activo vs Manual<br/>Tomar chat"]
  end

  subgraph repo ["Implementado en este repo"]
    Hook["GET y POST /api/webhook/whatsapp"]
    Bot["Bot de ingreso<br/>src/domain/intake.ts<br/>src/server/intake-service.ts"]
    Store["Persistencia<br/>src/server/store.ts"]
    GoogleRepo["Google Drive, Docs y Calendar<br/>src/server/google/sync.ts<br/>vista previa local si faltan credenciales"]
    Semaforo["Semáforo de pedidos<br/>/"]
    Chats["Chats en vivo<br/>/chats<br/>Bot / Manual y botón flotante"]
    Calc["Calculador de costos<br/>/calculador<br/>pendiente"]
    Demo["Modo demo<br/>sin WHATSAPP_ACCESS_TOKEN<br/>ni WHATSAPP_PHONE_NUMBER_ID"]
  end

  Cliente --> WebhookMeta
  WebhookMeta -.->|planificado| Trigger
  WebhookMeta -->|hoy| Hook
  Trigger --> Flag
  Flag -->|FAQ| Faq
  Flag -->|pedido y bot activo| Toma
  Toma --> DriveN
  Toma --> DocsN
  Toma --> CalN
  Faq --> SyncN
  Toma --> SyncN
  SyncN --> Semaforo
  SyncN --> Chats
  Hook --> Bot --> Store
  Bot --> GoogleRepo
  Store --> Semaforo
  Store --> Chats
  Chats --> Libre
  Chats --> Plantilla
  Bot --> Libre
  Graph --> Cliente
  Demo --> Chats
  Semaforo --- Calc
```

La línea punteada es el camino previsto. Mientras n8n no esté conectado, Meta sigue entrando por `/api/webhook/whatsapp`.

## Qué hace hoy este repositorio

```mermaid
sequenceDiagram
  autonumber
  participant Cliente as Cliente
  participant Meta as WhatsApp Cloud API
  participant Webhook as POST /api/webhook/whatsapp
  participant Bot as handleIntakeTurn
  participant DB as Persistencia
  participant Google as Drive, Docs y Calendar
  participant Graph as Graph API
  participant Panel as Panel /chats

  Note over Cliente,Graph: Implementado: mensaje entrante y bot de ingreso
  Cliente->>Meta: Mensaje o foto
  Meta->>Webhook: POST con x-hub-signature-256
  Webhook->>Webhook: authorizeWhatsappPost y claimWhatsappMessage
  opt Foto
    Webhook->>Graph: Descarga de media con WHATSAPP_ACCESS_TOKEN
    Graph-->>Webhook: Bytes de la imagen
  end
  Webhook->>Bot: handleIntakeTurn
  alt conversations.bot_paused
    Bot->>DB: Guarda el mensaje y no responde
  else Bot activo
    Bot->>DB: Avanza el brief y crea el pedido al completar
    opt Pedido recién creado
      Bot->>Google: syncOrderToGoogle
    end
    Bot-->>Webhook: replies
    Webhook->>Graph: sendWhatsappText
    Graph-->>Cliente: Respuesta del bot
  end

  Note over Panel,Cliente: Implementado: respuesta manual desde Chats
  Panel->>Panel: PATCH /api/chats/:id con botPaused
  alt Ventana 24 h activa
    Panel->>Graph: POST /api/chats/:id/reply y sendWhatsappText
    Graph-->>Cliente: Texto libre
  else Fuera de 24 h
    Panel->>Graph: POST /api/chats/:id/template y sendWhatsappTemplate
    Graph-->>Cliente: Plantilla actualizacion_pedido_taller
  end
```

El bot actual pregunta servicio y descripción, medidas, fecha y foto. Eso vive en `src/domain/intake.ts` y `src/domain/copy.ts`. Las respuestas automáticas salen como texto libre con `sendWhatsappText` y no consultan la ventana de 24 horas. Esa ventana sí la usa el panel de Chats, en `src/domain/chat-window.ts`.

`GET /api/webhook/whatsapp` responde el `hub.challenge` cuando el token coincide con `WHATSAPP_WEBHOOK_VERIFY_TOKEN`. Si el pedido vino de WhatsApp, `PATCH /api/orders/:id` puede enviar la misma plantilla con `sendOrderStatusUpdate`.

## Qué se mueve al flujo híbrido de n8n

```mermaid
sequenceDiagram
  autonumber
  participant Cliente as Cliente
  participant Meta as WhatsApp Cloud API
  participant N8n as n8n WhatsApp Trigger
  participant Faq as LLM y documento de FAQs
  participant Panel as Panel de este repo
  participant Google as Drive, Docs y Calendar
  participant Graph as Graph API

  Note over Cliente,Graph: Planificado / en iteración. No está implementado en este repo.
  Cliente->>Meta: Consulta o pedido
  Meta->>N8n: Webhook de Meta
  N8n->>Panel: Lee Bot activo vs Manual
  alt Manual / Tomar chat
    N8n->>Panel: Guarda el mensaje y no responde
  else Consulta frecuente
    N8n->>Faq: Pregunta con el documento de FAQs
    Faq-->>N8n: Respuesta
    N8n->>Graph: Texto libre dentro de la ventana de 24 h
    Graph-->>Cliente: Respuesta de FAQ
  else Toma de pedido
    N8n->>Cliente: 3 o 4 preguntas y foto de referencia
    N8n->>Google: Foto en Drive, ficha en Docs, entrega en Calendar
    N8n->>Panel: Sincroniza pedido y mensajes
  end
```

Ese flujo todavía no tiene archivos en este repositorio. Cuando se conecte, el panel sigue siendo la fuente de Semáforo de pedidos, Chats en vivo y el flag de pausa del bot.

## Implementado en este repo

| Bloque | Estado | Archivos y rutas |
| --- | --- | --- |
| Webhook de Meta | Implementado | `app/api/webhook/whatsapp/route.ts`, `src/server/whatsapp.ts` |
| Bot de ingreso | Implementado | `src/domain/intake.ts`, `src/domain/copy.ts`, `src/server/intake-service.ts` |
| Pausa del bot | Implementado | `conversations.bot_paused`, `migrations/003_conversation_bot.sql`, `PATCH /api/chats/:id` |
| Ventana de 24 h | Implementado en el panel de Chats | `src/domain/chat-window.ts`, `src/server/chats.ts` |
| Texto libre y plantilla | Implementado | `sendWhatsappText`, `sendWhatsappTemplate`, `POST /api/chats/:id/reply`, `POST /api/chats/:id/template` |
| Persistencia | Implementado | `src/server/store.ts`, `src/lib/db.ts`, `migrations/` |
| Google Drive, Docs y Calendar | Implementado, con vista previa local | `src/server/google/sync.ts`, `src/server/google/client.ts`, `POST /api/orders/:id/sync` |
| Semáforo de pedidos | Implementado | `app/page.tsx`, `src/ui/Dashboard.tsx`, `src/domain/semaphore.ts`, `GET /api/orders` |
| Chats en vivo | Implementado | `app/chats/page.tsx`, `src/ui/ChatsInbox.tsx`, `src/ui/Shell.tsx`, `GET /api/chats` |
| Calculador de costos | Pendiente | `app/calculador/page.tsx` |
| Simulador y modo demo | Implementado | `app/simulador/page.tsx`, `POST /api/simulator` |
| n8n, LLM y FAQs | Planificado / en iteración | Sin archivos en este repo |

## Variables de entorno

Los nombres están en `.env.example`, sin valores:

`WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN`, `GOOGLE_SERVICE_ACCOUNT_JSON`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`, `GOOGLE_DRIVE_FOLDER_ID`, `GOOGLE_CALENDAR_ID`, `DATABASE_URL`, `DATABASE_URL_UNPOOLED`.

Sin las dos primeras variables de WhatsApp, o en chats del simulador y pedidos de muestra, el envío queda en modo demostración.
