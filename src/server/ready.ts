import { ensureChatDemos, ensureServiceDemos, seedSampleOrdersIfEmpty } from "./seed";

let ready: Promise<void> | null = null;

export function ensureReady(): Promise<void> {
  ready ??= seedSampleOrdersIfEmpty()
    .then(() => ensureServiceDemos())
    .then(() => ensureChatDemos())
    .catch((error: unknown) => {
      ready = null;
      throw error;
    });
  return ready;
}
