/**
 * Two guides for an urgent moment (clinical sitting, 26 Dec 2026, Q28o): a patient missing from the ED,
 * and a legal form whose recorded end time has passed. App steps only, never clinical or legal advice.
 */
import type { HowTo } from "./ward-help-howto";

export const URGENT_JOBS: readonly HowTo[] = [
  {
    id: "ed-patient-missing",
    topic: "Beds and referrals",
    title: "What to do when a patient is missing from the ED",
    keywords:
      "missing absconded abscond absconding absent awol ran away walked out left without permission leave without permission cannot find gone",
    answer:
      "Follow your hospital's missing patient steps first. BedChart does not tell anyone. The patient stays on the ED board until someone presses Left the department in their Actions, so press it only once you know they are not coming back. If they are on a legal form, it still counts as current until someone records how it ended.",
    desks: ["ed"],
    acts: ["RECORD_LEFT_DEPARTMENT"],
    go: "ed",
    showMe: [
      {
        target: { sel: '[data-testid^="ward-ed-mark-left-"]' },
        title: "Left the department",
        body: "The patient stays on the board until you record this.",
      },
    ],
  },
  {
    id: "legal-form-ended",
    topic: "Handover and reports",
    title: "What to do when a legal form's end time has passed",
    keywords:
      "form expired expiry run out ran out lapsed ended end time passed recorded end time passed check the paper form end this form how it ended",
    answer:
      "BedChart says: Recorded end time passed. Check the paper form. The form still counts as current until someone records how it ended. On Legal forms, open the patient and choose How it ended in the form's details. On the ED board, open the Form menu and press End this form. If a new form was written, record it as well.",
    desks: ["ed", "coordinator", "ward"],
    acts: ["RECORD_LEGAL_FORM_DETAILS"],
    go: ["legal-forms", "ed"],
    showMe: [
      {
        target: [
          { sel: '[data-testid="ward-legal-form-details-ended"]' },
          { sel: '[data-testid^="ward-ed-end-form-toggle-"]' },
        ],
        title: "How it ended",
        body: "Open the patient first, then choose how the form ended.",
      },
    ],
  },
];
