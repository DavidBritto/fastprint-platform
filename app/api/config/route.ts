import { googleReadyForLiveSync, readGoogleConfig } from "../../../src/server/google/credentials";
import { requireOwner } from "../../../src/server/owner";
import { ensureReady } from "../../../src/server/ready";
import { resolveVerifyToken, whatsappLive, whatsappStatus } from "../../../src/server/whatsapp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const owner = await requireOwner(request);
  if (owner instanceof Response) return owner;
  await ensureReady();
  const google = readGoogleConfig();
  const published = (process.env.CURSOR_APP_ID?.trim() ?? "") !== "";
  const localVerifyToken = published ? null : await resolveVerifyToken();
  const origin = new URL(request.url).origin;
  return Response.json(
    {
      webhookPath: "/api/webhook/whatsapp",
      webhookUrl: `${origin}/api/webhook/whatsapp`,
      whatsapp: {
        ...whatsappStatus(),
        live: whatsappLive(),
        localVerifyToken,
      },
      google: {
        mode: google.mode,
        driveFolder: Boolean(google.driveFolderId),
        calendar: Boolean(google.calendarId),
        live: googleReadyForLiveSync(google),
      },
    },
    { headers: { "cache-control": "private, no-store" } },
  );
}
