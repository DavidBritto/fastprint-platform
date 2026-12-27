import type { Semaphore } from "../domain/semaphore";
import type { ChatMessage, ScoredOrder } from "../domain/types";

export type OrderLinks = {
  photo: string | null;
  photoKind: "drive" | "local" | "none";
  sheet: string;
  sheetKind: "docs" | "local";
  calendar: string;
  calendarKind: "calendar" | "local";
};

export type OrderView = ScoredOrder & {
  semaphore: Semaphore;
  demo?: boolean;
  links?: OrderLinks;
};

export type GoogleView = {
  orderId: string;
  mode: "local" | "google";
  status: "pendiente" | "sincronizado" | "error";
  folderUrl: string | null;
  photoUrl: string | null;
  docUrl: string | null;
  eventUrl: string | null;
  briefPreview: string;
  lastError: string | null;
  syncedAt: string | null;
  liveConfigured: boolean;
};

export type OrderDetailResponse = {
  order: OrderView;
  messages: ChatMessage[];
  google: GoogleView | null;
};
