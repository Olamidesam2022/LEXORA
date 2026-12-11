/**
 * One-time migration of browser storage keys from the old Lexora name to Wigbook,
 * so signed-in users keep their saved settings and "view as" session after the rename.
 * Copies a value only when the new key is empty, then removes the old key. Safe to run on every load.
 */
const RENAMES: Array<{ storage: "localStorage" | "sessionStorage"; from: string; to: string }> = [
  // Per-user settings: lexora-settings-<userId> → wigbook-settings-<userId>
  { storage: "localStorage", from: "lexora-settings-", to: "wigbook-settings-" },
  { storage: "sessionStorage", from: "lexora:view-as-user", to: "wigbook:view-as-user" },
];

export function migrateLegacyStorageKeys() {
  if (typeof window === "undefined") return;
  for (const { storage, from, to } of RENAMES) {
    try {
      const store = window[storage];
      const oldKeys: string[] = [];
      for (let i = 0; i < store.length; i += 1) {
        const key = store.key(i);
        if (key?.startsWith(from)) oldKeys.push(key);
      }
      for (const oldKey of oldKeys) {
        const newKey = to + oldKey.slice(from.length);
        const value = store.getItem(oldKey);
        if (value !== null && store.getItem(newKey) === null) store.setItem(newKey, value);
        store.removeItem(oldKey);
      }
    } catch {
      // Storage unavailable (private mode, quota): nothing to migrate.
    }
  }
}
