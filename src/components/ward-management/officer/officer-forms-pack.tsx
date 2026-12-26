"use client";

import { useRoleGate } from "@/components/ward-management/ward-role-gate";
import { useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { FileUp, Upload } from "lucide-react";

import { Button, Dialog, Field, Icon, StateLine, StatusGlyph, TextInput } from "@/components/wf";
import { formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import { useWardRaise, type WardRaise } from "@/components/ward-management/ward-flow-raise";
import { useWardFormSave } from "@/components/ward-management/use-ward-form-save";
import {
  ORDER_SIGHTING_NAME_MAX,
  type Movement,
  type MovementUploadedForm,
} from "@/components/ward-management/ward-model";
import { uploadedFileLabel, uploadedFileTypeOf } from "@/components/ward-management/ward-uploaded-file";
import { checkChosenFile } from "@/components/ward-management/ward-file-check";
import { FilePreviewButton } from "@/components/ward-management/ward-file-preview";
import { formTitleForCode } from "@/lib/form-register";
import {
  PACK_SLOT_PATTERN,
  packForm,
  packRequirement,
  type PackSlotKey,
  collectionGaps,
  legalNowTransportStatus,
  type TransportSiteUnits,
} from "@/components/ward-management/ward-transport-checks";
import {
  TRANSPORT_PAPERWORK_STATUS_WORDS,
  transportOrderSightedWords,
} from "@/components/ward-management/ward-transport-paperwork";

import { currentLegalPosition } from "@/components/ward-management/ward-legal-form-progression";
import { OfficerOnly } from "./officer-crew-only";
import styles from "./officer.module.css";

/**
 * THE TRANSPORT FORMS PACK (Josh, 9 Oct 2026, Transport page A). A transfer needs one of Form 1A,
 * 1B, 3B, 3D or 6A, plus a transport order (Form 4A; the paperwork rule also accepts 4C), plus a risk assessment. Each slot is read from the movement's own
 * `uploadedForms`, matched on the recorded form name, so the pack shows only what the record holds.
 * Uploading reuses `UPLOAD_PATIENT_FORM`: the file name and size are recorded, never its contents.
 * Sending the pack to a transport officer has no event yet, so it is a Preview control.
 */
export type { PackSlotKey };

type PackSlot = { key: PackSlotKey; label: string; codes: string[]; hint: string };

export const PACK_SLOTS: PackSlot[] = [
  {
    key: "legal",
    label: "Referral or order",
    codes: ["1A", "1B", "3B", "3D", "6A"],
    hint: "Form 1A, 1B, 3B, 3D or 6A",
  },
  // D-187 item 7: the slot itself stays open (it uploads a Form 4A), but the check that reads it is the
  // one paperwork rule, which also accepts a Form 4C and is not signed (D-189 item 8(b)).
  { key: "order", label: "Transport order", codes: ["4A"], hint: `Form 4A · ${TRANSPORT_PAPERWORK_STATUS_WORDS}` },
  { key: "risk", label: "Risk assessment", codes: [], hint: "Signed risk assessment" },
];

const SLOT_PATTERN = PACK_SLOT_PATTERN;

/** The latest recorded form that fills a slot, if any (`ward-transport-checks.ts`). */
export { packForm };

export function packCount(movement: Movement): number {
  return PACK_SLOTS.filter((slot) => packForm(movement, slot.key) !== undefined).length;
}

/**
 * Josh, 9 Oct 2026: a voluntary transfer needs no forms. An unrecorded status still needs the pack.
 * Audit A4-12: read from Legal now first, then the booking (`packRequirement`).
 */
export function packRequired(movement: Movement): boolean {
  return packRequirement(movement) !== "not_required";
}

/** A required pack with at least one slot still empty (includes a job with no status recorded). */
export function packOutstanding(movement: Movement): boolean {
  return packRequired(movement) && packCount(movement) < PACK_SLOTS.length;
}

/**
 * Audit A4-12: the hero's "Need forms" counts only jobs whose recorded status truly needs the pack.
 * A job with no status recorded anywhere is counted apart, never hidden.
 */
export function packNeedsForms(movement: Movement): boolean {
  return packRequirement(movement) === "required" && packCount(movement) < PACK_SLOTS.length;
}

function formNameFor(slot: PackSlot, code: string | undefined): string {
  if (slot.key === "risk") return "Risk assessment";
  const chosen = code ?? slot.codes[0]!;
  const title = formTitleForCode(chosen);
  return title ? `Form ${chosen} ${title}` : `Form ${chosen}`;
}

function slotTitle(slot: PackSlot, form: MovementUploadedForm | undefined): string {
  if (!form) return slot.label;
  if (slot.key === "risk") return "Risk assessment";
  const code = SLOT_PATTERN[slot.key].exec(form.formName)?.[1] ?? slot.codes[0];
  return `Form ${code} ${slot.key === "order" ? "transport order" : (formTitleForCode(code!) ?? "").toLowerCase()}`.trim();
}

/** The referral or order code the booking names, if it is one the legal slot accepts. */
function bookedLegalCode(movement: Movement): string | undefined {
  return /\b(1A|1B|3D)\b/i.exec(movement.transport?.formRequired ?? "")?.[1]?.toUpperCase();
}

/**
 * Finding 232 (27 Oct 2026): with no code in the booking, the legal slot opens on the movement's
 * recorded form when it is a 1A, 1B, 3B, 3D or 6A. The officer still confirms it by choosing the file.
 */
function recordedLegalCode(movement: Movement): string | undefined {
  // Audit H4: a form recorded as ended does not open the slot.
  const position = currentLegalPosition(movement);
  const code = position.ended ? undefined : position.form?.code;
  return code === "1A" || code === "1B" || code === "3D" ? code : undefined;
}

export function FormsPack({ movement, now, who }: { movement: Movement; now: Instant; who: string }) {
  const [uploading, setUploading] = useState<PackSlotKey | null>(null);
  const [sighting, setSighting] = useState<MovementUploadedForm | null>(null);
  // One desk stamp for the pack's two saves (upload and sighted).
  const raise = useWardRaise("officer");
  // RR-21 (26 Dec 2026): the officer sights the order here; a coordinator following along does not.
  const canSight = useRoleGate()("RECORD_ORDER_SIGHTED").allowed;
  const done = packCount(movement);
  const booked = bookedLegalCode(movement);
  return (
    <section className={styles.section} aria-label="Forms pack" data-testid={`ward-officer-forms-pack-${movement.id}`}>
      <div className={styles.sectionHead}>
        <h3 className={styles.sectionTitle}>Forms pack</h3>
        <span className={styles.sectionNote}>
          {packRequirement(movement) === "unknown" ? "Legal status not recorded · " : null}
          {done === PACK_SLOTS.length ? (
            <>
              <StatusGlyph tone="success" size={9} /> Complete
            </>
          ) : (
            `${PACK_SLOTS.length - done} to upload`
          )}
        </span>
      </div>
      <div className={styles.pack}>
        {PACK_SLOTS.map((slot) => {
          const form = packForm(movement, slot.key);
          // H-31 (Josh, 5 Dec 2026): the uploaded order says who sighted it and when, once recorded.
          const sighted = slot.key === "order" && form ? transportOrderSightedWords(movement, now) : undefined;
          return (
            <div key={slot.key} className={styles.slot} data-missing={form ? undefined : "true"}>
              <StatusGlyph tone={form && !(slot.key === "order" && !sighted) ? "success" : "neutral"} size={10} />
              <span className={styles.slotText}>
                <strong>{slotTitle(slot, form)}</strong>
                <span>
                  {sighted ? (
                    <span data-testid={`ward-officer-order-sighted-${movement.id}`}>
                      {sighted} · {uploadedFileLabel(form!)}
                    </span>
                  ) : form ? (
                    <>
                      {slot.key === "order"
                        ? `Uploaded ${formatInstantWithDay(form.uploadedAt, now)} · not yet sighted · `
                        : `${formatInstantWithDay(form.uploadedAt, now)} · `}
                      {uploadedFileLabel(form)}
                    </>
                  ) : slot.key === "legal" && booked ? (
                    `Booking names Form ${booked}, not uploaded`
                  ) : (
                    `Needed: ${slot.hint}`
                  )}
                </span>
              </span>
              <OfficerOnly>
                <span className={styles.slotActions}>
                  {slot.key === "order" && form && !sighted && canSight ? (
                    <Button
                      variant="sec"
                      size="sm"
                      data-testid={`ward-officer-record-sighted-${movement.id}`}
                      aria-label={`Record transport order sighted for ${who}`}
                      onClick={() => setSighting(form)}
                    >
                      Record sighted
                    </Button>
                  ) : null}
                  <Button
                    variant={form ? "ghost" : "sec"}
                    size="sm"
                    icon={form ? undefined : Upload}
                    aria-label={`${form ? "Replace" : "Upload"} ${slot.label.toLowerCase()} for ${who}`}
                    onClick={() => setUploading(slot.key)}
                  >
                    {form ? "Replace" : "Upload"}
                  </Button>
                </span>
              </OfficerOnly>
            </div>
          );
        })}
        {/* Redesign (31 Oct 2026): the count is said once, beside the heading ("3 to upload"), so the
            "0 of 3 uploaded" foot is gone. Audit round 2, A4-17: no "Send to officer" here; this pack
            is the officer's own. */}
      </div>
      {uploading ? (
        <PackUploadDialog
          movement={movement}
          slot={PACK_SLOTS.find((slot) => slot.key === uploading)!}
          initialCode={uploading === "legal" ? (booked ?? recordedLegalCode(movement)) : undefined}
          who={who}
          raise={raise}
          onClose={() => setUploading(null)}
        />
      ) : null}
      {sighting ? (
        <OrderSightedDialog
          movement={movement}
          form={sighting}
          who={who}
          raise={raise}
          onClose={() => setSighting(null)}
        />
      ) : null}
    </section>
  );
}

/**
 * H-31 (Josh, 5 Dec 2026): records who sighted the uploaded order. The desk and the time come from
 * the record; the person types their name or initials. It does not change whether the check passes.
 */
function OrderSightedDialog({
  movement,
  form,
  who,
  raise,
  onClose,
}: {
  movement: Movement;
  form: MovementUploadedForm;
  who: string;
  raise: WardRaise;
  onClose: () => void;
}) {
  const save = useWardFormSave(`officer-order-sighted-${movement.id}`);
  const [name, setName] = useState("");
  const ready = name.trim().length > 0 && name.trim().length <= ORDER_SIGHTING_NAME_MAX;
  return (
    <Dialog
      open
      onClose={onClose}
      title="Record order sighted"
      description={who}
      closeLabel="Close"
      secondary={[{ label: "Cancel", onAction: onClose }]}
      primary={{
        label: "Record sighted",
        loading: save.pending,
        disabledReason: ready ? undefined : "Type your name or initials first.",
        onAction: () => {
          if (!ready) return;
          save.submit(
            () => raise("RECORD_ORDER_SIGHTED", { movementId: movement.id, formId: form.id, name: name.trim() }),
            onClose,
          );
        },
      }}
    >
      <Field label="Your name or initials" id={`ward-officer-sighted-name-${movement.id}`}>
        <TextInput
          data-testid="ward-officer-sighted-name"
          autoComplete="off"
          maxLength={ORDER_SIGHTING_NAME_MAX}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </Field>
      <p className={styles.modalLead}>Records your desk, your name and the time on this order.</p>
      {save.error ? (
        <StateLine kind="error" compact title={save.error} data-testid="ward-officer-sighted-error" />
      ) : null}
    </Dialog>
  );
}

function PackUploadDialog({
  movement,
  slot,
  initialCode,
  who,
  raise,
  onClose,
}: {
  movement: Movement;
  slot: PackSlot;
  initialCode?: string;
  who: string;
  raise: WardRaise;
  onClose: () => void;
}) {
  // The dialog closes only once the upload is accepted; a refusal stays here with the choices kept.
  const save = useWardFormSave(`officer-pack-${movement.id}-${slot.key}`);
  const [code, setCode] = useState<string | undefined>(slot.codes.length === 1 ? slot.codes[0] : initialCode);
  const [file, setFile] = useState<{ name: string; size: number; type: string } | null>(null);
  const [chosen, setChosen] = useState<File | null>(null);
  const [fileProblem, setFileProblem] = useState<string | null>(null);
  const needsCode = slot.codes.length > 1;
  // Arrow keys move the choice within the radio group, which keeps a single Tab stop.
  const moveCode = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const step = ({ ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 } as Record<string, number>)[event.key];
    if (step === undefined) return;
    event.preventDefault();
    const from = code === undefined ? (step > 0 ? -1 : 0) : slot.codes.indexOf(code);
    const index = (from + step + slot.codes.length) % slot.codes.length;
    setCode(slot.codes[index]);
    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]')[index]?.focus();
  };
  const ready = file !== null && file.size > 0 && file.name.trim() !== "" && (!needsCode || code !== undefined);
  // Audit two #38 (N3): the kit `Dialog` draws the frame and holds focus; the choices are as before.
  return (
    <Dialog
      open
      onClose={onClose}
      title={`Upload ${slot.key === "risk" ? "risk assessment" : slot.key === "order" ? "Form 4A" : "referral or order"}`}
      description={who}
      closeLabel="Close upload"
      secondary={[{ label: "Cancel", onAction: onClose }]}
      primary={{
        label: "Add to pack",
        loading: save.pending,
        disabledReason: ready
          ? undefined
          : needsCode && code === undefined
            ? "Choose the form and a file first."
            : file && file.size === 0
              ? "This file is empty. Choose another file."
              : "Choose a file first.",
        onAction: () => {
          if (!ready || !file) return;
          save.submit(
            () =>
              raise("UPLOAD_PATIENT_FORM", {
                movementId: movement.id,
                formName: formNameFor(slot, code),
                fileType: uploadedFileTypeOf(file.name, file.type),
                sizeBytes: file.size,
              }),
            onClose,
          );
        },
      }}
    >
      {needsCode ? (
        // eslint-disable-next-line jsx-a11y/interactive-supports-focus -- roving tab stop: arrow keys bubble up from the focused tab, option or item
        <div className={styles.codeChoice} role="radiogroup" aria-label="Which form" onKeyDown={moveCode}>
          {slot.codes.map((option, index) => (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={code === option}
              tabIndex={code === option || (code === undefined && index === 0) ? 0 : -1}
              title={formTitleForCode(option) ?? undefined}
              onClick={() => setCode(option)}
            >
              Form {option}
            </button>
          ))}
        </div>
      ) : null}
      <label className={styles.drop}>
        <Icon icon={FileUp} size={20} />
        <span>
          <strong>{file ? file.name : "Choose a file"}</strong>
          <span>
            {/* C15: an empty file reads as empty, not "1 KB". */}
            {file
              ? file.size === 0
                ? "Empty file"
                : `${Math.max(1, Math.round(file.size / 1024))} KB`
              : "PDF or photo of the signed form, up to 2 MB"}
          </span>
        </span>
        <input
          type="file"
          accept=".pdf,.jpg,.jpeg,.png"
          aria-label="Form file"
          onChange={(event) => {
            const input = event.target;
            const next = input.files?.[0];
            setFileProblem(null);
            if (!next) {
              setFile(null);
              setChosen(null);
              return;
            }
            // C15: an empty file reads as empty, and the pack says why it waits.
            if (next.size === 0) {
              setFile({ name: next.name, size: 0, type: next.type });
              setChosen(null);
              return;
            }
            // The type is read from the file's first bytes, and the size is held to 2 MB.
            void checkChosenFile(next).then((checked) => {
              if (!checked.ok) {
                setFileProblem(checked.message);
                setFile(null);
                setChosen(null);
                input.value = "";
                return;
              }
              setFile({ name: next.name, size: next.size, type: next.type });
              setChosen(next);
            });
          }}
        />
      </label>
      {fileProblem ? (
        <StateLine kind="error" compact title={fileProblem} data-testid="ward-officer-pack-file-problem" />
      ) : null}
      {chosen ? <FilePreviewButton className={styles.previewButton} getBlob={() => chosen} /> : null}
      <p className={styles.modalLead}>
        Records the file type and size on this job. The file name and contents are not stored.
      </p>
      {save.error ? (
        <p role="alert" data-testid="ward-officer-pack-upload-error">
          {save.error}
        </p>
      ) : null}
    </Dialog>
  );
}

/**
 * Deep audit (4 Nov 2026): the Involuntary chip read 0 beside jobs under Form 4C, because it only
 * counted the status typed on the booking. The booked status wins; otherwise Legal now decides.
 */
export function jobIsInvoluntary(movement: Movement): boolean {
  return (movement.transport?.transportLegalStatus ?? legalNowTransportStatus(movement)) === "involuntary";
}

/** The Forms cell of a job row: dots, then only the gap that blocks the next step (deep audit, 4 Nov 2026). */
export function OfficerFormsCell({ movement, units }: { movement: Movement; units: TransportSiteUnits }) {
  if (!packRequired(movement)) return <span className={styles.muted}>Not needed</span>;
  const forms = packCount(movement);
  const blocksCollection =
    movement.transport?.collectedAt === undefined &&
    collectionGaps(movement, units).includes("transport_order_missing");
  return (
    <span className={styles.formsCell} title={`${forms} of ${PACK_SLOTS.length} forms recorded`}>
      <span className={styles.formDots} aria-hidden="true">
        {PACK_SLOTS.map((slot) => (
          <StatusGlyph key={slot.key} tone={packForm(movement, slot.key) ? "success" : "neutral"} size={9} />
        ))}
      </span>
      {forms === PACK_SLOTS.length ? (
        <span data-complete="true">All forms</span>
      ) : blocksCollection ? (
        // D-170 item 5: no form number; D-189 item 8(b) and review R4: "rule not signed", in the one rule's words.
        <span className={styles.formsMissing}>{`Order not uploaded · ${TRANSPORT_PAPERWORK_STATUS_WORDS}`}</span>
      ) : (
        <span className={styles.formsQuiet}>{PACK_SLOTS.length - forms} to upload</span>
      )}
    </span>
  );
}
