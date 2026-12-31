// The stored shapes of repatriation plans, home-service returns and support notifications. Kept apart
// from `ward-flow-storage-validation.ts` for its line cap, which applies them.
import * as z from "zod/mini";
import { HOME_SERVICE_ANSWERS, RETURN_PREREQUISITES } from "./out-of-area/home-service-return";
import { TYPED_TEXT_NOT_KEPT } from "./ward-flow-demo-storage-constants";
import { REPATRIATION_MODES } from "./ward-flow-events";
import { WARD_FLOW_ROLE_LABELS } from "./ward-flow-roles";
import { TRANSPORT_LEGAL_STATUSES, TRANSPORT_PROVIDERS } from "./ward-model";
import {
  SUPPORT_NOTIFICATION_OCCASIONS,
  SUPPORT_NOTIFICATION_OUTCOMES,
  SUPPORT_NOTIFICATION_PARTIES,
} from "./ward-support-notifications";

// zod 4 numbers refuse NaN and both infinities.
const finite = z.number();
const text = z.string();
const bool = z.boolean();
const id = text.check(z.minLength(1));

// D-18/D-72: closed record shapes mirror shared validation, with typed values replaced.
const notKept = z.literal(TYPED_TEXT_NOT_KEPT);
export const role = z.enum(Object.keys(WARD_FLOW_ROLE_LABELS) as [string, ...string[]]);
const repatriationFields = {
  admissionId: id,
  at: finite,
  // W13 (Josh's card 3, 5 Nov 2026): a plan may be recorded with no provider or depart time.
  estimatedAt: z.optional(finite),
  by: role,
  homeHospital: text,
  // R2-3-14: a blank CAD number is "CAD to follow" (W13), so it is kept as it is.
  cadNumber: z.union([notKept, z.literal("")]),
  receivingWardAgreed: bool,
  mode: z.enum(REPATRIATION_MODES),
  provider: z.optional(z.enum(TRANSPORT_PROVIDERS)),
  transportLegalStatus: z.enum(TRANSPORT_LEGAL_STATUSES),
  agreedAt: z.optional(finite),
  agreedBy: z.optional(role),
  form4CReceived: z.optional(bool),
  escortRequired: z.optional(bool),
};
const agreementPair = (row: { agreedAt?: number; agreedBy?: string }) =>
  (row.agreedAt === undefined) === (row.agreedBy === undefined);
const priorRepatriation = z.strictObject(repatriationFields).check(z.refine(agreementPair));
export const repatriation = z
  .strictObject({
    ...repatriationFields,
    earlier: z.optional(z.array(priorRepatriation)),
  })
  .check(
    z.refine(agreementPair),
    z.refine((row) =>
      (row.earlier ?? []).every((prior) => prior.admissionId === row.admissionId && prior.at <= row.at),
    ),
  );
// Package E: one closed-list home-service return record per existing stay.
export const homeServiceReturn = z.strictObject({
  admissionId: id,
  // Membership is checked against the saved scenario below, as a repatriation's is.
  homeHospital: text,
  requestedAt: finite,
  requestedBy: role,
  answer: z.optional(z.enum(HOME_SERVICE_ANSWERS)),
  answeredAt: z.optional(finite),
  answeredBy: z.optional(role),
  prerequisites: z.array(z.enum(RETURN_PREREQUISITES)),
  nextReviewAt: z.optional(finite),
});
export const supportNotification = z.strictObject({
  id,
  occasion: z.enum(SUPPORT_NOTIFICATION_OCCASIONS),
  subjectId: id,
  party: z.enum(SUPPORT_NOTIFICATION_PARTIES),
  outcome: z.enum(SUPPORT_NOTIFICATION_OUTCOMES),
  // Told carries who and when; not applicable carries the reason (`typedRecordsResolve`).
  who: z.optional(notKept),
  contactedAt: z.optional(finite),
  reason: z.optional(notKept),
  at: finite,
  by: role,
});
