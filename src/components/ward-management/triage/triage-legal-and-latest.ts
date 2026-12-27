/**
 * Legal status in full words, as chosen on the form; nothing is computed or checked. A form number
 * or date is typed, so it is never on the record.
 */
export const LEGAL = [
  ["vol", "Voluntary"],
  // D-187 item 18 (TW-107): the approved status words (D-170 item 4, D-187 item 2), not tied to a form number.
  ["ref", "Referred for psychiatric examination"],
  ["det", "Detained"],
  ["cto", "Community treatment order"],
  ["ito", "Inpatient treatment order"],
  ["nyr", "Not yet recorded"],
] as const;
