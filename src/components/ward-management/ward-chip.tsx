// src/components/ward-management/ward-chip.tsx

/**
 * The six states a Ward Flow row can be in. `cancelled` and `enroute` exist because the transport
 * screen needs six legible stage labels and four were not enough — they were added there first and
 * are hoisted here so the seventh screen does not invent a seventh spelling.
 */
export type WardChipLevel = "urgent" | "routine" | "stalled" | "accepted" | "enroute" | "cancelled";
