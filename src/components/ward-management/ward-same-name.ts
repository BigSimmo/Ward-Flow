import { NAME_NOT_RECORDED, UMRN_NOT_RECORDED } from "@/components/ward-management/ward-patient-resolver";

/** The tag's words, on every list (DA-055, clinical sitting 26 Dec 2026). */
export const SAME_NAME_WORDS = "Same name";

/**
 * The one same-name rule, on every list as on the ward board (Josh, 26 Dec 2026): two people clash on
 * their SURNAME, whatever their given names (H-23), or when one surname starts the other (CS-16).
 */
export function surnamesClash(one: string, other: string): boolean {
  const a = one.trim().toLowerCase();
  const b = other.trim().toLowerCase();
  return a !== "" && b !== "" && (a.startsWith(b) || b.startsWith(a));
}

/**
 * The ids of the people on one list whose surname clashes with somebody else's on it. Reads the
 * resolver's surname-first name; a name not recorded or not shown has no surname to compare, and one
 * hospital number is one person, never a clash with themselves.
 */
export function sameNameIds(
  people: readonly { readonly id: string; readonly formalName: string; readonly umrn: string }[],
): ReadonlySet<string> {
  const named = people.flatMap(({ id, formalName, umrn }) => {
    const comma = formalName.indexOf(",");
    const surname = comma > 0 ? formalName.slice(0, comma).trim() : "";
    return surname === "" || formalName === NAME_NOT_RECORDED ? [] : [{ id, surname, umrn }];
  });
  const clashing = new Set<string>();
  named.forEach((one, index) => {
    for (const other of named.slice(index + 1)) {
      if (one.umrn === other.umrn && one.umrn !== UMRN_NOT_RECORDED) continue;
      if (surnamesClash(one.surname, other.surname)) clashing.add(one.id).add(other.id);
    }
  });
  return clashing;
}
