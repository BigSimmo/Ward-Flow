// src/components/ward-management/ward-account-hash.ts
//
// 🔒 **WHAT THIS BROWSER KEEPS IN PLACE OF AN ACCOUNT ID.** A web storage entry that only needs to
// tell two accounts apart (the device's last account, whose "since you looked" picture this is) keeps
// this short one-way hash, never the account id itself. The hash is for equality only: nothing reads
// an account back out of it, and nothing should try.

/** FNV-1a (32 bit) over the account id as eight hex digits: enough to tell two accounts apart. */
export function hashAccountId(accountId: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < accountId.length; index++) {
    hash ^= accountId.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}
