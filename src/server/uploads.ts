const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "image/svg+xml"]);

export async function readImageUpload(file: File): Promise<{ mimeType: string; bytes: Uint8Array }> {
  const mimeType = file.type || "application/octet-stream";
  if (!ALLOWED.has(mimeType)) {
    throw new Error("La foto tiene que ser JPG, PNG, WEBP o GIF.");
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.byteLength === 0) throw new Error("La foto llegó vacía.");
  if (bytes.byteLength > 4_000_000) throw new Error("La foto no puede pesar más de 4 MB.");
  return { mimeType, bytes };
}
