/**
 * D-684: the one neutral tie rule for every list sorted by wait or arrival. Two people with the same
 * time keep the order their records were made in, so two desks reading aloud match.
 *
 * It reads the record id, not a list position: ids are numbered in the order records are stored, and
 * an id is the same on every desk whatever that desk's list leaves out. Numbers compare as numbers,
 * so WF-999 comes before WF-9100.
 */
let collator: Intl.Collator | undefined;

export function byRecordOrder(a: { readonly id: string }, b: { readonly id: string }): number {
  collator ??= new Intl.Collator("en-AU", { numeric: true });
  return collator.compare(a.id, b.id);
}
