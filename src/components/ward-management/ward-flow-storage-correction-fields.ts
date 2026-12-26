import * as z from "zod/mini";
import { WARD_FLOW_ROLE_LABELS, type WardFlowRole } from "./ward-flow-roles";

/** The stored shape of `ward-corrections.ts`. Each list is absent in older saves. */
const correction = {
  at: z.number(),
  by: z.enum(Object.keys(WARD_FLOW_ROLE_LABELS) as [WardFlowRole, ...WardFlowRole[]]),
};

export const confirmationCorrectionFields = {
  confirmationCorrections: z.optional(z.array(z.strictObject({ ...correction, confirmedAt: z.number() }))),
};
export const departureCorrectionFields = {
  departureCorrections: z.optional(z.array(z.strictObject({ ...correction, leftAt: z.number() }))),
};
export const identityCorrectionFields = {
  identityCorrections: z.optional(
    z.array(
      z.strictObject({
        ...correction,
        umrn: z.optional(z.string()),
        givenName: z.optional(z.string()),
        familyName: z.optional(z.string()),
        dateOfBirth: z.optional(z.string()),
      }),
    ),
  ),
};
