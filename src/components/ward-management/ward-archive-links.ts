/**
 * A cut-short History read (the newest rows only, D-330) can hold a departed stay but not the older
 * referral or movement it names, so the merged workspace fails the shared-state check. This drops each
 * loaded archived record whose linked record is held neither live nor in what was loaded, until none
 * is left dangling. A whole read never drops anything. Leaf module: the server and the browser share it.
 */
type Row = { collection: string; body?: unknown };
type Linked = Record<string, unknown>;

/** The id fields each archived collection names, and the collection each one points into. */
const LINKS: Record<string, readonly (readonly [string, string])[]> = {
  movements: [
    ["referralId", "referrals"],
    ["admissionId", "admissions"],
    ["sourceAdmissionId", "admissions"],
    ["referralSourceAdmissionId", "admissions"],
  ],
  admissions: [
    ["referralId", "referrals"],
    ["movementId", "movements"],
  ],
  bedReleases: [["admissionId", "admissions"]],
};

export function dropDanglingArchived<T extends Row>(live: object, loaded: readonly T[]): T[] {
  const present = new Map<string, Set<unknown>>();
  const add = (collection: string, record: unknown) => {
    const id = (record as { id?: unknown } | null)?.id;
    if (!present.has(collection)) present.set(collection, new Set());
    present.get(collection)!.add(id);
  };
  for (const collection of Object.keys(LINKS).concat("referrals")) {
    const rows = (live as Linked)[collection];
    if (Array.isArray(rows)) for (const record of rows) add(collection, record);
  }
  let kept = [...loaded];
  for (const row of kept) add(row.collection, row.body);
  for (let changed = true; changed;) {
    changed = false;
    kept = kept.filter((row) => {
      const body = (row.body ?? {}) as Linked;
      const dangling = (LINKS[row.collection] ?? []).some(
        ([field, target]) => typeof body[field] === "string" && !present.get(target)?.has(body[field]),
      );
      if (dangling) {
        present.get(row.collection)?.delete((row.body as { id?: unknown } | undefined)?.id);
        changed = true;
      }
      return !dangling;
    });
  }
  return kept;
}
