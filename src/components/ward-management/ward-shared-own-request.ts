import type { SharedAccessRequest } from "./ward-shared-access-types";

/**
 * Item 90 (18 Dec 2026): the newest answer to this account's own request for access, read when none
 * is open, so a person with no role is told whether it was approved or declined. The server sends
 * only the caller's own row, and never who answered (`ownRequest` in workspace-access.mjs).
 */
type SharedAccessAnswer = {
  role: string;
  scope: unknown;
  decision: "approved" | "declined";
  decidedAt: string;
};

/** This account's own open request, or with none open its newest answer. */
export type SharedOwnRequestStatus = { request: SharedAccessRequest | null; answered?: SharedAccessAnswer };

/** Reads the server's reply, keeping an answer only when every field has its expected type. */
export function ownRequestStatusOf(value: unknown): SharedOwnRequestStatus {
  const body = (value ?? {}) as { request?: SharedAccessRequest | null; answered?: Partial<SharedAccessAnswer> };
  const answered = body.answered;
  const valid =
    typeof answered === "object" &&
    answered !== null &&
    typeof answered.role === "string" &&
    (answered.decision === "approved" || answered.decision === "declined") &&
    typeof answered.decidedAt === "string";
  return {
    request: body.request ?? null,
    ...(valid
      ? {
          answered: {
            role: answered.role!,
            scope: answered.scope,
            decision: answered.decision!,
            decidedAt: answered.decidedAt!,
          },
        }
      : {}),
  };
}

/** Reads this account's own request through the client's request call; refused when the read fails. */
export async function readOwnRequestStatus(
  request: (path: string) => Promise<{ response: Response; value: unknown }>,
): Promise<SharedOwnRequestStatus> {
  const { response, value } = await request("/v1/workspace/access/request");
  if (!response.ok) throw new Error("Your request could not be read");
  return ownRequestStatusOf(value);
}
