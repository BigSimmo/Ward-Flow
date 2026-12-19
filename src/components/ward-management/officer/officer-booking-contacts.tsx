"use client";

/**
 * TR4 (3 Nov 2026): the providers' numbers beside Log booking, so the officer does not leave the
 * dialog to find them. Every number is synthetic, from the ACMA range set aside for fiction
 * ((08) 5550 xxxx), and the block says so. Copy puts the number on the clipboard; nothing dials.
 * A15-29 (13 Nov 2026): the numbers and hours are read from the On-call directory's rows, so a
 * provider never has a second, different number here.
 */
import { useState } from "react";
import { Check, Copy } from "lucide-react";

import { copyTextToClipboard } from "@/components/ward-management/ward-clipboard";
import { keepTimesWhole } from "@/components/ward-management/ward-clock";
import {
  BOOKABLE_TRANSPORT_PROVIDERS,
  type TransportProvider,
  type TravelMode,
} from "@/components/ward-management/ward-model";
import { directoryEntryById, windowText } from "@/components/ward-management/on-call/on-call-directory";

import own from "./officer-booking-contacts.module.css";
import styles from "./officer.module.css";

/** Each provider a booking can name, and its On-call directory row. */
export const PROVIDER_DIRECTORY_IDS: readonly { provider: TravelMode; id: string }[] = [
  { provider: "Patient transport service", id: "sw-pts" },
  { provider: "Mental Health Transport", id: "sw-mhtx" },
  { provider: "Ambulance (St John)", id: "sw-sja" },
  { provider: "RFDS", id: "sw-rfds" },
];

const CONTACTS: readonly { provider: TravelMode; number: string; hours: string }[] = PROVIDER_DIRECTORY_IDS.flatMap(
  ({ provider, id }) => {
    const line = directoryEntryById(id)?.lines[0];
    return line?.number ? [{ provider, number: line.number, hours: windowText(line.window) }] : [];
  },
);

/** The synthetic number for a provider named on a booking, if the list has one. */
function providerNumber(provider: string | undefined): string | undefined {
  return CONTACTS.find((contact) => contact.provider === provider)?.number;
}

/** TR2 (3 Nov 2026): the provider's synthetic number in the job's facts, with a quiet copy button. */
export function ProviderNumber({ provider }: { provider: string | undefined }) {
  const [copied, setCopied] = useState(false);
  const number = providerNumber(provider);
  if (!number) return null;
  return (
    <span className={own.factNumber}>
      <span className={styles.mono}>{number}</span>
      <span className={own.synthetic}>synthetic</span>
      <button
        type="button"
        className={styles.contactCopy}
        aria-label={`Copy the ${provider} number`}
        onClick={() =>
          void copyTextToClipboard(number).then(
            () => setCopied(true),
            () => setCopied(false),
          )
        }
      >
        {copied ? (
          <Check size={14} strokeWidth={1.75} aria-hidden="true" />
        ) : (
          <Copy size={14} strokeWidth={1.75} aria-hidden="true" />
        )}
      </button>
    </span>
  );
}

/**
 * The list is also the provider picker: choosing a row answers "Who is collecting" in the form beside
 * it, so the officer finds the number and records the provider in one tap.
 */
export function OfficerBookingContacts({
  selected,
  onPick,
  note,
  headingId = "ward-officer-contacts-heading",
  className,
  everyProvider = false,
  hoursNote,
}: {
  selected?: TransportProvider;
  onPick?: (provider: TravelMode) => void;
  note?: string;
  headingId?: string;
  className?: string;
  /**
   * Audit three #37: the list is the form's only provider picker, so it also lists the ways to travel
   * with no number to call (police escort, ward escort, family or carer).
   */
  everyProvider?: boolean;
  /** Item 126: a grey note on the hours, shown under the heading, next to the hours it describes. */
  hoursNote?: string;
}) {
  const shownNote =
    note ?? (everyProvider ? "Choose who is collecting." : "Choose the one you booked and it fills Who is collecting.");
  const others = everyProvider
    ? BOOKABLE_TRANSPORT_PROVIDERS.filter((provider) => !CONTACTS.some((contact) => contact.provider === provider))
    : [];
  const [copied, setCopied] = useState<string | null>(null);
  const copy = (number: string) => {
    void copyTextToClipboard(number).then(
      () => setCopied(number),
      () => setCopied(null),
    );
  };
  return (
    <section className={className ? `${styles.contacts} ${className}` : styles.contacts} aria-labelledby={headingId}>
      <h3 id={headingId} className={styles.contactsHead}>
        {everyProvider ? "Who is collecting" : "Call a provider"}
        <span className={styles.contactsTag}>Synthetic numbers</span>
      </h3>
      {hoursNote ? (
        <p className={own.note} data-testid="transport-provider-hours">
          {hoursNote}
        </p>
      ) : null}
      <ul className={styles.contactsList}>
        {CONTACTS.map((contact) => {
          const chosen = selected === contact.provider;
          return (
            <li
              key={contact.provider}
              className={`${styles.contactRow} ${own.row}`}
              data-chosen={chosen ? "true" : undefined}
            >
              <button
                type="button"
                className={own.pick}
                aria-pressed={chosen}
                onClick={() => onPick?.(contact.provider)}
                data-testid={`ward-officer-contact-${contact.provider}`}
                data-provider-pick=""
              >
                <span className={styles.contactText}>
                  <b>
                    {chosen ? <Check size={14} strokeWidth={1.75} aria-hidden="true" /> : null}
                    {contact.provider}
                  </b>
                  <span>
                    <span className={styles.mono}>{contact.number}</span> ·{" "}
                    {/* Item 126 review fix: "6:00 am to 10:00 pm" stays on one line. */}
                    <span className={own.hours}>{keepTimesWhole(contact.hours)}</span>
                  </span>
                </span>
              </button>
              <button
                type="button"
                className={styles.contactCopy}
                onClick={() => copy(contact.number)}
                aria-label={`Copy the ${contact.provider} number`}
              >
                {copied === contact.number ? (
                  <Check size={14} strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <Copy size={14} strokeWidth={1.75} aria-hidden="true" />
                )}
              </button>
            </li>
          );
        })}
        {others.map((provider) => {
          const chosen = selected === provider;
          return (
            <li key={provider} className={`${styles.contactRow} ${own.row}`} data-chosen={chosen ? "true" : undefined}>
              <button
                type="button"
                className={own.pick}
                aria-pressed={chosen}
                onClick={() => onPick?.(provider)}
                data-testid={`ward-officer-contact-${provider}`}
                data-provider-pick=""
              >
                <span className={styles.contactText}>
                  <b>
                    {chosen ? <Check size={14} strokeWidth={1.75} aria-hidden="true" /> : null}
                    {provider}
                  </b>
                  <span>No number to call</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className={own.note}>{shownNote}</p>
    </section>
  );
}
