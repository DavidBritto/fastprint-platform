import { requireIdentity } from "../../cursor/identity.js";

export async function requireOwner(request: Request): Promise<Response | { name: string }> {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  const name = typeof identity.name === "string" && identity.name.trim() ? identity.name : "Taller";
  return { name };
}
