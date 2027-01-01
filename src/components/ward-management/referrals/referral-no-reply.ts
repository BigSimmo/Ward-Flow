/**
 * The no-reply timer's home is the ward root, `ward-referral-no-reply.ts`, so the shared due time
 * (`ward-referral-due.ts`) can read it without importing a screen
 * (`tests/ward-import-map-guard.test.ts`). This file keeps the old path working.
 */
export * from "@/components/ward-management/ward-referral-no-reply";
