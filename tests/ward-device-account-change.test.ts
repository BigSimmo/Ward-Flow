import { describe, expect, it } from "vitest";

import { WARD_DEVICE_ACCOUNT_KEY, beginWardDeviceAccount } from "@/components/ward-management/ward-browser-data";

/** Item 13 (30 Nov 2026 rulings, R6): a different person at a shared PC starts with empty pins and reminders. */
function memoryStorage(entries: Record<string, string>) {
  const values = new Map(Object.entries(entries));
  return {
    get length() {
      return values.size;
    },
    key: (index: number) => [...values.keys()][index] ?? null,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
    keys: () => [...values.keys()].sort(),
  };
}

const lists = {
  "ward-flow-my-patients": '["PT-003"]',
  "ward-flow-my-wards": '["U-1"]',
  "wf-mock-tools-reminders": "[]",
  "ward-flow-rail": "closed",
  "ward-flow:auth:recovery-verifier:v1": "x",
  "clinical-kb-theme": "dark",
};

/** A device where account A signed in, pinned and closed the browser without signing out. */
function deviceLeftBy(account: string) {
  const storage = memoryStorage({});
  beginWardDeviceAccount(account, storage);
  for (const [key, value] of Object.entries(lists)) storage.setItem(key, value);
  return storage;
}

describe("beginWardDeviceAccount", () => {
  it("keeps the same person's lists across a closed browser", () => {
    const storage = deviceLeftBy("account-a");
    expect(beginWardDeviceAccount("account-a", storage)).toEqual([]);
    expect(storage.getItem("ward-flow-my-patients")).toBe('["PT-003"]');
  });

  it("clears the last person's pins and reminders for a different account, keeping settings and other apps", () => {
    const storage = deviceLeftBy("account-a");
    const removed = beginWardDeviceAccount("account-b", storage);
    expect(removed.sort()).toEqual(["ward-flow-my-patients", "ward-flow-my-wards", "wf-mock-tools-reminders"]);
    expect(storage.keys()).toEqual([
      "clinical-kb-theme",
      WARD_DEVICE_ACCOUNT_KEY,
      "ward-flow-rail",
      "ward-flow:auth:recovery-verifier:v1",
    ]);
  });

  it("stores a short hash, never the account id", () => {
    const storage = memoryStorage({});
    beginWardDeviceAccount("synthetic-account-id-123", storage);
    const mark = storage.getItem(WARD_DEVICE_ACCOUNT_KEY)!;
    expect(mark).toMatch(/^[0-9a-f]{8}$/);
    expect(mark).not.toContain("synthetic");
  });
});
