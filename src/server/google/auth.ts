import { createSign } from "node:crypto";
import type { GoogleWorkspaceConfig } from "./credentials";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SCOPES = [
  "https://www.googleapis.com/auth/drive",
  "https://www.googleapis.com/auth/documents",
  "https://www.googleapis.com/auth/calendar",
].join(" ");

type TokenCache = { token: string; expiresAt: number };

const cache = globalThis as unknown as { googleToken?: TokenCache };

function base64url(value: string | Buffer): string {
  return Buffer.from(value).toString("base64url");
}

function serviceAccountJwt(email: string, privateKey: string): string {
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = base64url(
    JSON.stringify({
      iss: email,
      scope: SCOPES,
      aud: TOKEN_URL,
      iat: now,
      exp: now + 3600,
    }),
  );
  const signer = createSign("RSA-SHA256");
  signer.update(`${header}.${claim}`);
  const signature = signer.sign(privateKey, "base64url");
  return `${header}.${claim}.${signature}`;
}

async function exchange(body: URLSearchParams): Promise<string> {
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!response.ok) {
    throw new Error(`Google no entregó un token (${response.status})`);
  }
  const json = (await response.json()) as { access_token?: string; expires_in?: number };
  if (!json.access_token) throw new Error("Google no entregó un token");
  cache.googleToken = {
    token: json.access_token,
    expiresAt: Date.now() + Math.max(30, (json.expires_in ?? 3600) - 60) * 1000,
  };
  return json.access_token;
}

export async function getGoogleAccessToken(config: GoogleWorkspaceConfig): Promise<string> {
  if (cache.googleToken && cache.googleToken.expiresAt > Date.now()) {
    return cache.googleToken.token;
  }
  if (config.serviceAccount) {
    const assertion = serviceAccountJwt(config.serviceAccount.clientEmail, config.serviceAccount.privateKey);
    return exchange(
      new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion,
      }),
    );
  }
  if (config.oauth) {
    return exchange(
      new URLSearchParams({
        grant_type: "refresh_token",
        client_id: config.oauth.clientId,
        client_secret: config.oauth.clientSecret,
        refresh_token: config.oauth.refreshToken,
      }),
    );
  }
  throw new Error("Google Workspace no está configurado");
}
