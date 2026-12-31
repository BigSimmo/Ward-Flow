import { CHROME_ROLE_LABELS, type WardChromeRole } from "./ward-chrome-role";
import type { SharedAsk } from "./ward-shared-push-api";

/** FR-14: tells the server this desk has the referral open; answers with the other desks' roles. */
export async function referralOpen(ask: SharedAsk, id: string): Promise<string[]> {
  try {
    const { response, value } = await ask("/v1/workspace/referral-open", { id });
    const roles = response.ok ? (value as { alsoOpen?: unknown } | null)?.alsoOpen : undefined;
    return Array.isArray(roles) ? roles.filter((role): role is string => typeof role === "string") : [];
  } catch {
    return []; // A courtesy line only: with no answer it says nothing.
  }
}

/** "Also open on: Bed coordinator", desk roles only, or `undefined` when nobody else has it open. */
export function alsoOpenLine(roles: readonly string[]): string | undefined {
  const desks = roles.flatMap((role) =>
    Object.hasOwn(CHROME_ROLE_LABELS, role) ? [CHROME_ROLE_LABELS[role as WardChromeRole]] : [],
  );
  return desks.length > 0 ? `Also open on: ${desks.join(", ")}` : undefined;
}
