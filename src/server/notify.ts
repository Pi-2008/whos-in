import "server-only";
import { db, schema } from "./db";

/** Insert a notification row. UI for notifications arrives in Phase 7. */
export function notify(userId: string, type: string, payload: Record<string, unknown> = {}) {
  db.insert(schema.notifications).values({ userId, type, payload }).run();
}
