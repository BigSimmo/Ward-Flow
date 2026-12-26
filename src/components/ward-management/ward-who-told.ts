/**
 * Who was told, chosen and never typed (clinical sitting 26 Dec 2026, Q28l): it records that someone
 * was told and when, with no name. An older record keeps the words typed then and still reads.
 */
export const WHO_TOLD = ["Carer", "Advocate", "Support person"] as const;
export type WhoTold = (typeof WHO_TOLD)[number];
export const WHO_TOLD_ITEMS = WHO_TOLD.map((who) => ({ id: who, label: who }));
