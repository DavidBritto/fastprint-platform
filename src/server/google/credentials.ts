export type GoogleAuthMode = "service_account" | "oauth" | "local";

export interface ServiceAccountCredentials {
  clientEmail: string;
  privateKey: string;
}

export interface OAuthCredentials {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
}

export interface GoogleWorkspaceConfig {
  mode: GoogleAuthMode;
  driveFolderId: string | null;
  calendarId: string | null;
  serviceAccount: ServiceAccountCredentials | null;
  oauth: OAuthCredentials | null;
}

function read(name: string): string {
  return process.env[name]?.trim() ?? "";
}

function parseServiceAccount(raw: string): ServiceAccountCredentials | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { client_email?: string; private_key?: string };
    if (!parsed.client_email || !parsed.private_key) return null;
    return {
      clientEmail: parsed.client_email,
      privateKey: parsed.private_key.replace(/\\n/g, "\n"),
    };
  } catch {
    return null;
  }
}

/** Credentials stay on the server. The UI only learns whether they are present. */
export function readGoogleConfig(): GoogleWorkspaceConfig {
  const serviceAccount = parseServiceAccount(read("GOOGLE_SERVICE_ACCOUNT_JSON"));
  const clientId = read("GOOGLE_CLIENT_ID");
  const clientSecret = read("GOOGLE_CLIENT_SECRET");
  const refreshToken = read("GOOGLE_REFRESH_TOKEN");
  const oauth =
    clientId && clientSecret && refreshToken ? { clientId, clientSecret, refreshToken } : null;
  const driveFolderId = read("GOOGLE_DRIVE_FOLDER_ID") || null;
  const calendarId = read("GOOGLE_CALENDAR_ID") || null;
  const mode: GoogleAuthMode = serviceAccount ? "service_account" : oauth ? "oauth" : "local";
  return { mode, driveFolderId, calendarId, serviceAccount, oauth };
}

export function googleReadyForLiveSync(config: GoogleWorkspaceConfig): boolean {
  return config.mode !== "local" && Boolean(config.driveFolderId) && Boolean(config.calendarId);
}
