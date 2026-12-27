const DRIVE = "https://www.googleapis.com/drive/v3";
const DRIVE_UPLOAD = "https://www.googleapis.com/upload/drive/v3";
const CALENDAR = "https://www.googleapis.com/calendar/v3";

async function googleFetch(token: string, url: string, init: RequestInit = {}): Promise<Response> {
  const response = await fetch(url, {
    ...init,
    headers: {
      authorization: `Bearer ${token}`,
      ...(init.headers ?? {}),
    },
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Google respondió ${response.status}${detail ? `: ${detail.slice(0, 180)}` : ""}`);
  }
  return response;
}

export async function createDriveFolder(
  token: string,
  name: string,
  parentId: string,
): Promise<{ id: string; url: string }> {
  const response = await googleFetch(token, `${DRIVE}/files?fields=id,webViewLink`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name,
      mimeType: "application/vnd.google-apps.folder",
      parents: [parentId],
    }),
  });
  const json = (await response.json()) as { id: string; webViewLink?: string };
  return { id: json.id, url: json.webViewLink ?? `https://drive.google.com/drive/folders/${json.id}` };
}

export async function uploadDriveFile(
  token: string,
  input: { name: string; mimeType: string; bytes: Uint8Array; parentId: string },
): Promise<{ id: string; url: string }> {
  const boundary = "taller_boundary";
  const metadata = JSON.stringify({ name: input.name, parents: [input.parentId] });
  const head = Buffer.from(
    `--${boundary}\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n--${boundary}\r\ncontent-type: ${input.mimeType}\r\n\r\n`,
  );
  const tail = Buffer.from(`\r\n--${boundary}--`);
  const body = Buffer.concat([head, Buffer.from(input.bytes), tail]);
  const response = await googleFetch(
    token,
    `${DRIVE_UPLOAD}/files?uploadType=multipart&fields=id,webViewLink`,
    {
      method: "POST",
      headers: { "content-type": `multipart/related; boundary=${boundary}` },
      body,
    },
  );
  const json = (await response.json()) as { id: string; webViewLink?: string };
  return { id: json.id, url: json.webViewLink ?? `https://drive.google.com/file/d/${json.id}/view` };
}

export async function createGoogleDoc(
  token: string,
  input: { title: string; body: string; parentId: string },
): Promise<{ id: string; url: string }> {
  const boundary = "taller_doc_boundary";
  const metadata = JSON.stringify({
    name: input.title,
    mimeType: "application/vnd.google-apps.document",
    parents: [input.parentId],
  });
  const payload =
    `--${boundary}\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n` +
    `--${boundary}\r\ncontent-type: text/plain; charset=UTF-8\r\n\r\n${input.body}\r\n` +
    `--${boundary}--`;
  const response = await googleFetch(
    token,
    `${DRIVE_UPLOAD}/files?uploadType=multipart&fields=id,webViewLink`,
    {
      method: "POST",
      headers: { "content-type": `multipart/related; boundary=${boundary}` },
      body: payload,
    },
  );
  const json = (await response.json()) as { id: string; webViewLink?: string };
  return { id: json.id, url: json.webViewLink ?? `https://docs.google.com/document/d/${json.id}/edit` };
}

export async function updateGoogleDoc(token: string, fileId: string, body: string): Promise<void> {
  await googleFetch(token, `${DRIVE_UPLOAD}/files/${encodeURIComponent(fileId)}?uploadType=media`, {
    method: "PATCH",
    headers: { "content-type": "text/plain; charset=UTF-8" },
    body,
  });
}

export async function upsertCalendarEvent(
  token: string,
  calendarId: string,
  eventId: string | null,
  event: {
    summary: string;
    description: string;
    date: string;
  },
): Promise<{ id: string; url: string }> {
  const payload = {
    summary: event.summary,
    description: event.description,
    start: { date: event.date },
    end: { date: nextDate(event.date) },
  };
  const base = `${CALENDAR}/calendars/${encodeURIComponent(calendarId)}/events`;
  const response = eventId
    ? await googleFetch(token, `${base}/${encodeURIComponent(eventId)}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      })
    : await googleFetch(token, base, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
  const json = (await response.json()) as { id: string; htmlLink?: string };
  return { id: json.id, url: json.htmlLink ?? "" };
}

function nextDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + 1));
  return next.toISOString().slice(0, 10);
}
