import { buildBriefDocument, calendarEventTitle } from "../../domain/brief-doc";
import { todayInArgentina } from "../../domain/dates";
import { scoreOrder } from "../../domain/priority";
import type { ScoredOrder } from "../../domain/types";
import { getGoogleSync, getMedia, getOrder, listMessages, saveGoogleSync, type GoogleSyncRecord } from "../store";
import { getGoogleAccessToken } from "./auth";
import {
  createDriveFolder,
  createGoogleDoc,
  updateGoogleDoc,
  uploadDriveFile,
  upsertCalendarEvent,
} from "./client";
import { googleReadyForLiveSync, readGoogleConfig } from "./credentials";

export interface GoogleSyncView extends GoogleSyncRecord {
  liveConfigured: boolean;
}

function localRecord(orderId: string, preview: string, previous: GoogleSyncRecord | null): GoogleSyncRecord {
  return {
    orderId,
    mode: "local",
    status: "sincronizado",
    folderId: previous?.folderId ?? `local-folder-${orderId}`,
    folderUrl: null,
    photoFileId: previous?.photoFileId ?? null,
    photoUrl: null,
    docId: previous?.docId ?? `local-doc-${orderId}`,
    docUrl: null,
    eventId: previous?.eventId ?? `local-event-${orderId}`,
    eventUrl: null,
    briefPreview: preview,
    lastError: null,
    syncedAt: new Date().toISOString(),
  };
}

async function loadScored(orderId: string): Promise<ScoredOrder | null> {
  const order = await getOrder(orderId);
  if (!order) return null;
  return scoreOrder(order, todayInArgentina());
}

/**
 * Sync one order to Drive, Docs and Calendar.
 * Without credentials, the same brief is stored locally so the owner can preview it.
 */
export async function syncOrderToGoogle(orderId: string): Promise<GoogleSyncView> {
  const scored = await loadScored(orderId);
  if (!scored) throw new Error("Pedido no encontrado");
  const today = todayInArgentina();
  const previous = await getGoogleSync(orderId);
  const transcript = scored.conversationId ? await listMessages(scored.conversationId) : [];
  const photo = scored.photoMediaId ? await getMedia(scored.photoMediaId) : null;
  const config = readGoogleConfig();
  const live = googleReadyForLiveSync(config);

  const previewDoc = buildBriefDocument(
    scored,
    today,
    photo ? "Foto guardada en el taller (se sube a Drive al conectar Google)" : null,
    transcript,
  );

  if (!live) {
    const record = localRecord(orderId, previewDoc.body, previous);
    if (photo) record.photoFileId = scored.photoMediaId;
    await saveGoogleSync(record);
    return { ...record, liveConfigured: false };
  }

  try {
    const token = await getGoogleAccessToken(config);
    const parent = config.driveFolderId!;
    let folderId = previous?.mode === "google" ? previous.folderId : null;
    let folderUrl = previous?.mode === "google" ? previous.folderUrl : null;
    if (!folderId) {
      const folder = await createDriveFolder(token, `${scored.code} · ${scored.customerName}`, parent);
      folderId = folder.id;
      folderUrl = folder.url;
    }

    let photoFileId = previous?.mode === "google" ? previous.photoFileId : null;
    let photoUrl = previous?.mode === "google" ? previous.photoUrl : null;
    if (photo && !photoFileId) {
      const uploaded = await uploadDriveFile(token, {
        name: `${scored.code}-referencia`,
        mimeType: photo.mimeType,
        bytes: photo.bytes,
        parentId: folderId,
      });
      photoFileId = uploaded.id;
      photoUrl = uploaded.url;
    }

    const doc = buildBriefDocument(scored, today, photoUrl, transcript);
    let docId = previous?.mode === "google" ? previous.docId : null;
    let docUrl = previous?.mode === "google" ? previous.docUrl : null;
    if (docId) {
      await updateGoogleDoc(token, docId, doc.body);
    } else {
      const created = await createGoogleDoc(token, { title: doc.title, body: doc.body, parentId: folderId });
      docId = created.id;
      docUrl = created.url;
    }

    const event = await upsertCalendarEvent(token, config.calendarId!, previous?.mode === "google" ? previous.eventId : null, {
      summary: calendarEventTitle(scored, today),
      description: [
        doc.body,
        docUrl ? `Brief: ${docUrl}` : "",
        photoUrl ? `Foto: ${photoUrl}` : "",
        folderUrl ? `Carpeta: ${folderUrl}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
      date: scored.targetDate,
    });

    const record: GoogleSyncRecord = {
      orderId,
      mode: "google",
      status: "sincronizado",
      folderId,
      folderUrl,
      photoFileId,
      photoUrl,
      docId,
      docUrl,
      eventId: event.id,
      eventUrl: event.url,
      briefPreview: doc.body,
      lastError: null,
      syncedAt: new Date().toISOString(),
    };
    await saveGoogleSync(record);
    return { ...record, liveConfigured: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo sincronizar con Google";
    const record: GoogleSyncRecord = {
      ...(previous ?? localRecord(orderId, previewDoc.body, null)),
      orderId,
      briefPreview: previewDoc.body,
      status: "error",
      lastError: message,
      syncedAt: new Date().toISOString(),
    };
    await saveGoogleSync(record);
    return { ...record, liveConfigured: true };
  }
}

export async function ensureLocalPreview(orderId: string): Promise<GoogleSyncView | null> {
  const existing = await getGoogleSync(orderId);
  if (existing) return { ...existing, liveConfigured: googleReadyForLiveSync(readGoogleConfig()) };
  try {
    return await syncOrderToGoogle(orderId);
  } catch {
    return null;
  }
}
