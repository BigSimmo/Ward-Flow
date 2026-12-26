"use client";

/**
 * THE ONE SUBURB LOOKUP CARD (D-91, Josh, 31 Oct 2026: "the three suburb lookups" become one).
 * Community, the ward's Discharges tab and the Tools sheet each drew their own suburb box; they
 * already share one engine (#1123), and now they share this card. Drawn here, on Community; the
 * other two take it when their pages are built.
 *
 * - The kit's page search field (`SearchField`): a whole suburb, an alias or a 4-digit postcode. A
 *   postcode lists every suburb filed under it.
 * - Each suburb answers on its own, with its postcodes and its state as a word: Reviewed,
 *   Contested, Unreviewed or Not found.
 * - **A contested or unreviewed suburb names no single clinic.** Contested shows its note and every
 *   reading beside its document; unreviewed shows its note and no team. Only a reviewed row names
 *   its team or teams, and only there may the caller add its own actions (Open, Show in list).
 * - Optional quick picks, as one sliding row on a phone (the kit's `phoneRows`).
 *
 * Synthetic catchment data only. Typed words stay in memory: never in the address, a log or storage.
 * (Community's picks may be its recent suburbs, kept by their document names: community-recent-suburbs.ts.)
 *
 * Example (the Tools sheet):
 *
 *     <SuburbLookupCard teamActions={(clinic) => <Button size="sm">Refer to {clinic}</Button>} />
 */
import { useId, useMemo, useState, type ReactNode } from "react";
import { MapPin, Search } from "lucide-react";

import {
  Badge,
  Card,
  CardBody,
  CardHead,
  SearchField,
  ShowMoreRow,
  StatusGlyph,
  buttonClass,
  cx,
  phoneRows,
  type WfTone,
} from "@/components/wf";
import type { CatchmentLookup } from "@/components/ward-management/ward-catchment";

import { catchmentLookupsFor, isPostcodeQuery } from "./community-suburb-lookup";
import styles from "./community-suburb-lookup-card.module.css";
import { useShowAll } from "@/components/ward-management/use-printing";

/** A postcode can file many suburbs under it: the first few answer, then Show more. */
const SUBURBS_SHOWN = 3;

const STATE_WORD: Record<CatchmentLookup["state"], { word: string; tone: WfTone }> = {
  reviewed: { word: "Reviewed", tone: "success" },
  contested: { word: "Contested", tone: "warning" },
  unreviewed: { word: "Unreviewed", tone: "warning" },
  unknown: { word: "Not found", tone: "neutral" },
};

export type SuburbLookupCardProps = {
  /** The card's heading. */
  title?: string;
  /** One quiet line beside the heading. */
  note?: ReactNode;
  /** Suburbs offered as one tap (Community: the suburbs whose row names more than one team). */
  picks?: readonly string[];
  /** Searches the empty card offers to try, when the page owns the field. */
  examples?: readonly string[];
  /** The quick picks' spoken name. */
  picksLabel?: string;
  /** A visible word that leads the picks row ("Recent"), so a history row reads as one (audit three review). */
  picksHeading?: string;
  /** A reviewed team's second line, for example its health service and suburb count. */
  teamMeta?: (clinic: string) => ReactNode;
  /** A reviewed team's own actions. Never drawn for a contested or unreviewed suburb. */
  teamActions?: (clinic: string) => ReactNode;
  /** `bar`: the field and the answer side by side on a wide screen (Community's full-width bar). */
  layout?: "stacked" | "bar";
  /** On a phone, no card chrome: the page's own pane is the card (Community's Suburb pane). */
  plainOnPhone?: boolean;
  /**
   * The typed words, when the page owns the field (Community's page top, Josh 9 Nov 2026): the card
   * then answers this query and draws no field of its own. Left out, the card keeps its own field.
   */
  query?: string;
  /** Called when a quick pick sets the query the page owns. */
  onQueryChange?: (query: string) => void;
  className?: string;
};

export function SuburbLookupCard({
  title = "Suburb lookup",
  note,
  picks = [],
  examples = [],
  picksLabel = "Suburbs to try",
  picksHeading,
  teamMeta,
  teamActions,
  layout = "stacked",
  plainOnPhone = false,
  query: ownedQuery,
  onQueryChange,
  className,
}: SuburbLookupCardProps) {
  const id = useId();
  // Opens empty, nothing chosen (Josh, 31 Oct 2026): a warning shows only once the reader picks or
  // types a suburb.
  const [ownQuery, setOwnQuery] = useState("");
  const owned = ownedQuery !== undefined;
  const query = owned ? ownedQuery : ownQuery;
  const setQuery = (next: string) => (owned ? onQueryChange?.(next) : setOwnQuery(next));
  const [showAll, setShowAll] = useShowAll();
  // A new query from the page's own field starts the answer short again.
  const [shownFor, setShownFor] = useState(query);
  if (shownFor !== query) {
    setShownFor(query);
    setShowAll(false);
  }
  const trimmed = query.trim();
  const lookups = useMemo(() => catchmentLookupsFor(trimmed), [trimmed]);
  const shown = showAll ? lookups : lookups.slice(0, SUBURBS_SHOWN);

  return (
    <Card
      className={cx(styles.card, plainOnPhone && styles.plainOnPhone, className)}
      aria-labelledby={`${id}-title`}
      data-testid="suburb-lookup-card"
    >
      {/* #25 (audit two, 27 Nov 2026): no head aside by default; the page or tile already asks the question. */}
      <CardHead
        id={`${id}-title`}
        title={title}
        eyebrow
        aside={note ? <span className={styles.headNote}>{note}</span> : undefined}
      />
      <CardBody className={cx(styles.body, layout === "bar" && styles.bar)}>
        <div className={styles.ask} data-empty={owned && picks.length === 0 ? "" : undefined}>
          {owned ? null : (
            <SearchField
              id={`${id}-field`}
              label="Suburb or postcode"
              placeholder="Suburb, alias or postcode"
              value={query}
              onValueChange={(next) => {
                setQuery(next);
                setShowAll(false);
              }}
            />
          )}
          {picks.length > 0 ? (
            <div className={cx(styles.picks, phoneRows.chipRow)} role="group" aria-label={picksLabel}>
              {picksHeading ? (
                <span className={styles.picksHeading} aria-hidden="true">
                  {picksHeading}
                </span>
              ) : null}
              {picks.map((pick) => (
                <button
                  key={pick}
                  type="button"
                  className={cx(buttonClass({ variant: "sec", size: "sm" }), styles.pick, phoneRows.chip)}
                  aria-pressed={pick.toLowerCase() === trimmed.toLowerCase()}
                  onClick={() => {
                    setQuery(pick);
                    setShowAll(false);
                  }}
                >
                  {pick}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {/* Not a live region: as today, the answer is read when the reader moves to it, so no count
            is spoken on each keystroke without the words that say where it comes from. */}
        {/* #25 (audit two): with quick picks, an empty card shows the picks only, no "Type a suburb" hint. */}
        {trimmed === "" && picks.length > 0 ? null : (
          <div className={styles.answer} id={`${id}-answer`} data-empty={trimmed === "" ? "" : undefined}>
            {trimmed === "" && owned ? (
              <div className={styles.start}>
                <span className={styles.startIcon}>
                  <MapPin size={18} strokeWidth={1.75} aria-hidden="true" />
                </span>
                <div className={styles.startText}>
                  <p className={styles.startTitle}>Find the team that covers a suburb</p>
                  <p className={styles.startLine}>Type a suburb, its other name or a postcode in the search above.</p>
                </div>
                {examples.length > 0 ? (
                  <div className={styles.examples} role="group" aria-label="Example searches">
                    <span aria-hidden="true">For example</span>
                    {examples.map((example) => (
                      <button
                        key={example}
                        type="button"
                        className={cx(buttonClass({ variant: "sec", size: "sm" }), styles.pick)}
                        onClick={() => setQuery(example)}
                      >
                        {example}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : trimmed === "" ? (
              // Gate r10 FIX 2: the empty card's one quiet line spans the card, glyph then sentence.
              <p className={cx(styles.hint, styles.hintEmpty)}>
                <Search size={14} strokeWidth={1.75} aria-hidden="true" />
                Type a suburb or a 4-digit postcode.
              </p>
            ) : lookups.length === 0 ? (
              <p className={styles.hint}>No suburb is filed under postcode {trimmed} in the catchment documents.</p>
            ) : (
              <>
                {isPostcodeQuery(trimmed) ? (
                  <p className={styles.postcodeLine}>
                    <b className={styles.num}>{lookups.length}</b> {lookups.length === 1 ? "suburb" : "suburbs"} filed
                    under {trimmed}
                  </p>
                ) : null}
                {shown.map((lookup, index) => (
                  <SuburbAnswer
                    key={`${lookup.suburb ?? lookup.query}-${index}`}
                    lookup={lookup}
                    teamMeta={teamMeta}
                    teamActions={teamActions}
                  />
                ))}
                {lookups.length > SUBURBS_SHOWN ? (
                  <ShowMoreRow onClick={() => setShowAll((all) => !all)} expanded={showAll} controls={`${id}-answer`}>
                    {showAll ? "Show fewer" : `Show all ${lookups.length}`}
                  </ShowMoreRow>
                ) : null}
              </>
            )}
          </div>
        )}
      </CardBody>
    </Card>
  );
}

/** One suburb's answer: its name, postcodes and state, then what that state allows it to say. */
function SuburbAnswer({
  lookup,
  teamMeta,
  teamActions,
}: {
  lookup: CatchmentLookup;
  teamMeta?: (clinic: string) => ReactNode;
  teamActions?: (clinic: string) => ReactNode;
}) {
  const state = STATE_WORD[lookup.state];
  const answers = lookup.state === "unknown" ? [] : lookup.answers;
  const postcodes = [...new Set(answers.flatMap((answer) => answer.postcodes))];
  const name = lookup.suburb ?? lookup.query.trim();
  const viaAlias = lookup.matchedVia?.kind === "alias" ? lookup.query.trim() : null;
  const clinics = lookup.state === "reviewed" ? [...new Set(answers.flatMap((answer) => answer.clinics))] : [];

  return (
    <section className={styles.suburb} aria-label={name}>
      <header className={styles.suburbHead}>
        <span className={styles.suburbName}>
          {name}
          {viaAlias ? <span className={styles.alias}>written {viaAlias}</span> : null}
        </span>
        {postcodes.length > 0 ? <span className={styles.postcodes}>{postcodes.join(", ")} WA</span> : null}
        <Badge tone={state.tone} size="sm" className={styles.state}>
          {state.word}
        </Badge>
      </header>

      {lookup.state === "reviewed" ? (
        <>
          {clinics.length > 1 ? (
            // The warning comes first, before any team: the reader checks which one before opening it.
            <p className={styles.warn} data-testid="suburb-lookup-shared-warning">
              <StatusGlyph tone="warning" size={9} />
              {clinics.length} teams name {name}. Check the right one.
            </p>
          ) : null}
          <ul className={styles.teams}>
            {clinics.map((clinic) => (
              <li key={clinic} className={styles.team}>
                <span className={styles.teamName}>
                  {clinic}
                  {teamMeta ? <span className={styles.teamMeta}>{teamMeta(clinic)}</span> : null}
                </span>
                {teamActions ? <span className={styles.teamActions}>{teamActions(clinic)}</span> : null}
              </li>
            ))}
          </ul>
        </>
      ) : lookup.state === "contested" ? (
        <>
          <p className={styles.note}>{lookup.note}</p>
          {/* Every reading beside its document, never one picked: the reader chooses. */}
          <ul className={styles.readings} aria-label={`Readings for ${name}`}>
            {lookup.answers.map((answer, index) => (
              <li key={`${answer.document.id}-${index}`} className={styles.reading}>
                <span className={styles.readingText}>{answer.clinics.join(" / ") || "No clinic recorded"}</span>
                <span className={styles.readingSource}>
                  {answer.document.id}
                  {answer.document.date ? `, ${answer.document.date}` : ""}
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : lookup.state === "unreviewed" ? (
        <>
          <p className={styles.note}>{lookup.note}</p>
          <p className={styles.quiet}>No team is named here until the row is reviewed. Check the source row first.</p>
        </>
      ) : (
        <p className={styles.note}>{lookup.note}</p>
      )}
    </section>
  );
}
