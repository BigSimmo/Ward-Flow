"use client";

/*
 * The Midland demo team on a phone (Community team phone design, approved by Josh 1 Nov 2026, Q155).
 * The same demo data as the desktop sections (Q126, Q132), drawn with the shared phone parts: the
 * band hero with three figures, the section track, phone rows and the bottom sheet. Nothing is saved.
 */

import { useCallback, useState, type ReactNode } from "react";
import { Check, ChevronDown, ChevronRight, FileText, Search, Inbox } from "lucide-react";
import {
  Button,
  PhoneListRow,
  PhoneSheet,
  ScrollRow,
  Segmented,
  SrOnly,
  StatusGlyph,
  EmptyState,
} from "@/components/wf";
import { perthClockTime } from "@/components/ward-management/ward-clock";
import { fieldsMatchEveryWord } from "@/components/ward-management/search/search-text";
import phone from "../community-team-phone.module.css";
import type { CommunityTeamSection } from "../community-screen-hero";
import { DEMO_FIGURES, MIDLAND_SAMPLE_PEOPLE, SENT, TODAY, staffName } from "./midland-demo";
import { useMidlandLiveFigures } from "./midland-live-figures";
import { useMidlandDay, useMidlandDemo, useMidlandDischarged } from "./use-midland-demo";
import {
  setMidlandCaseloadFilter,
  useMidlandCaseloadFilter,
  type MidlandCaseloadFilter,
} from "./midland-caseload-filter";
import { setMidlandFollowUpTarget } from "./midland-follow-up-target";
import { ctoWords, NOT_SEEN_WORDS } from "./parts";
import { ReferralPage, useAnswer } from "./team-referrals";
import { useAllocateDialog, useAnsweredRows } from "./team-answered";
import { openReferrals, useMidlandDecisions } from "./midland-decisions";
import { useRegisterWardBarPlaceSwitch } from "@/components/ward-management/shell/ward-bar-place-switch";
import { useRecordFollowUpContact } from "./use-record-follow-up-contact";
import p from "./midland-phone.module.css";
import { MIDLAND_ACT_NOW_ATTR, MIDLAND_ACT_NOW_STEP_ATTR, MidlandTop } from "./midland-top";

const f = DEMO_FIGURES;
const SHOWN = 8;
/** HOW-WE-WORK D4: an unconnected control says exactly this. */

function Card({ title, aside, children }: { title?: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className={p.card} aria-label={title}>
      {title ? (
        <div className={p.cardHead}>
          <h2 className={p.cardTitle}>{title}</h2>
          {aside}
        </div>
      ) : null}
      {children}
    </section>
  );
}

function GroupHead({
  title,
  hint,
  danger,
  actNow,
}: {
  title: string;
  hint?: string;
  danger?: boolean;
  /** The act-now group: Open next presses the first row, and Show act now scrolled to and focuses it. */
  actNow?: boolean;
}) {
  return (
    <p className={p.groupHead} {...(actNow ? { [MIDLAND_ACT_NOW_ATTR]: "", tabIndex: -1 } : {})}>
      {danger ? <StatusGlyph tone="danger" size={12} /> : null}
      <span>{title}</span>
      {hint ? <span className={p.hint}>{hint}</span> : null}
    </p>
  );
}

function Name({ n, u }: { n: string; u: string }) {
  return (
    <>
      {n} <span className={p.mono}>{u}</span>
    </>
  );
}

function More({
  shown,
  total,
  open,
  onToggle,
  what,
}: {
  shown: number;
  total: number;
  open: boolean;
  onToggle: () => void;
  what?: string;
}) {
  if (total <= shown) return null;
  return (
    <button type="button" className={p.more} aria-expanded={open} onClick={onToggle}>
      {open ? "Show fewer" : `Show ${total - shown} ${what ?? "more"}`}
    </button>
  );
}

function HomeSection({ go }: { go: (s: CommunityTeamSection) => void }) {
  // Q25 (clinical sitting 26 Dec 2026): Record saves against this person, as on a computer.
  const followUp = useRecordFollowUpContact();
  const [week, setWeek] = useState(false);
  const [allCms, setAllCms] = useState(false);
  const { STAFF, REFERRALS } = useMidlandDemo();
  const day = useMidlandDay();
  const cms = STAFF.filter((s) => s.load);
  // Same decision state as the Referrals tab (and the tablet home): once answered, it leaves Act now.
  const decisions = useMidlandDecisions();
  const open = openReferrals(REFERRALS, decisions);
  const sallowfieldOpen = open.some(({ r }) => r.id === "r1");
  const actNow = [
    {
      id: "fu",
      what: followUp.contact
        ? `Contact recorded at ${perthClockTime(new Date(followUp.contact.at))}`
        : followUp.result
          ? `7-day follow-up: ${followUp.result.label}`
          : "7-day follow-up due today",
      n: MIDLAND_SAMPLE_PEOPLE.thornbury,
      u: "UM200288",
      meta: "left RGH Adult Secure · Byrne, Tom",
      when: "Day 7",
      action: followUp.cleared ? "Open" : "Record",
      act: !followUp.cleared,
      done: followUp.cleared,
      run: followUp.cleared ? () => go("hospital") : followUp.record,
    },
    ...(sallowfieldOpen
      ? [
          {
            id: "ref",
            what: "Referral past its answer time",
            n: MIDLAND_SAMPLE_PEOPLE.sallowfield,
            u: "UM200322",
            meta: "from GP · psychiatrist review",
            when: "3d 1h",
            action: "Answer",
            run: () => go("referrals"),
          },
        ]
      : []),
    {
      id: "book",
      what: "Leaving hospital, no follow-up booked",
      n: MIDLAND_SAMPLE_PEOPLE.greymantle,
      u: "UM100095",
      meta: "Moodjar · Mallard, Jodie",
      when: day("Wed 4 Nov"),
      // D-192 (5): booking a follow-up is not built here, so the row shows no Book button.
    },
  ];
  const thisWeek = [
    {
      id: "alloc",
      what: "Waiting for a case manager",
      n: MIDLAND_SAMPLE_PEOPLE.elmsworth,
      u: "UM200152",
      meta: day("+4 more · accepted Thu 29 Oct"),
      when: "4d",
      action: "Allocate",
    },
    {
      id: "cto",
      what: "CTO review due",
      n: MIDLAND_SAMPLE_PEOPLE.jessop,
      u: "UM200204",
      meta: day("+2 more · Doyle, Marcus · ends 9 Nov"),
      when: day("Wed 4 Nov"),
      action: "Open",
    },
    {
      id: "seen",
      what: NOT_SEEN_WORDS,
      n: MIDLAND_SAMPLE_PEOPLE.dunmore,
      u: "UM200140",
      meta: "+1 more · Mallard, Jodie",
      when: "31d",
      action: "Open",
    },
    {
      id: "nocm",
      what: "Admitted with no case manager",
      n: MIDLAND_SAMPLE_PEOPLE.emberfall,
      u: "UM100093",
      meta: "SJGM Adult Open · discharge date passed",
      when: "20d",
      action: "Allocate",
    },
  ];
  return (
    <>
      <Card
        title="Team list"
        aside={<span className={p.tag}>To do {actNow.length - (followUp.cleared ? 1 : 0) + thisWeek.length}</span>}
      >
        <GroupHead
          title={`Act now ${actNow.length - (followUp.cleared ? 1 : 0)}`}
          hint="needs someone today"
          danger
          actNow
        />
        <ul className={p.rows}>
          {actNow.map((r) => (
            <PhoneListRow
              key={r.id}
              as="li"
              actNow={r.act}
              // Open next presses this row's one action, its step (audit four #56).
              {...(r.run ? { [MIDLAND_ACT_NOW_STEP_ATTR]: "" } : {})}
              leading={<StatusGlyph tone={r.done ? "success" : r.act ? "danger" : "warning"} size={12} />}
              name={r.what}
              meta={
                <>
                  <Name n={r.n} u={r.u} /> · {r.meta}
                </>
              }
              value={r.when}
              action={r.action && r.run ? { label: r.action, onAction: r.run } : undefined}
            />
          ))}
        </ul>
        {week ? (
          <>
            <GroupHead title={`This week ${thisWeek.length}`} />
            <ul className={p.rows}>
              {thisWeek.map((r) => (
                <PhoneListRow
                  key={r.id}
                  as="li"
                  leading={<StatusGlyph tone="neutral" size={12} />}
                  name={r.what}
                  meta={
                    <>
                      <Name n={r.n} u={r.u} /> · {r.meta}
                    </>
                  }
                  value={r.when}
                  action={{
                    label: r.action,
                    onAction: () => {
                      if (r.id === "cto") setMidlandCaseloadFilter("ctoDue");
                      go(r.action === "Allocate" || r.id === "seen" || r.id === "cto" ? "caseload" : "home");
                    },
                  }}
                />
              ))}
            </ul>
          </>
        ) : null}
        <More shown={0} total={thisWeek.length} open={week} onToggle={() => setWeek(!week)} what="for this week" />
      </Card>

      <Card title="Caseload by case manager" aside={<span className={p.small}>of agreed limit</span>}>
        <ul className={p.rows}>
          {(allCms ? cms : cms.slice(0, 4)).map((s) => (
            <li key={s.id} className={p.cmRow}>
              <span>
                <b>{s.name}</b>
                <span className={p.small}>{s.role.replace(" case manager", "")}</span>
              </span>
              <span className={p.limit} aria-hidden="true">
                <i style={{ width: `${((s.load ?? 0) / (s.cap ?? 20)) * 100}%` }} />
              </span>
              <span className={p.mono}>
                {s.load}/{s.cap}
              </span>
            </li>
          ))}
        </ul>
        <More shown={4} total={cms.length} open={allCms} onToggle={() => setAllCms(!allCms)} />
      </Card>
    </>
  );
}

function CaseloadSection() {
  const { CLIENTS, STAFF } = useMidlandDemo();
  const filter = useMidlandCaseloadFilter();
  const [find, setFind] = useState("");
  const [cm, setCm] = useState("");
  const [all, setAll] = useState(false);
  const rows = CLIENTS.filter((c) => {
    if (filter !== "all" && !(c.flags ?? []).includes(filter)) return false;
    if (cm === "psych" && !c.psychOnly) return false;
    if (cm && cm !== "psych" && c.cm !== cm) return false;
    // Search audit, 8 Nov 2026: every word in any order, so "Smith Jane" finds "Jane Smith".
    return !find.trim() || fieldsMatchEveryWord(find, [c.n]);
  });
  const chips: { id: MidlandCaseloadFilter; label: string; n: number }[] = [
    { id: "all", label: "All", n: f.caseload },
    { id: "hosp", label: "In hospital", n: f.inHospital },
    { id: "cto", label: "On a CTO", n: f.onCto },
    { id: "ctoDue", label: "CTO review due", n: f.ctoReviewsDue },
    { id: "notSeen", label: NOT_SEEN_WORDS, n: f.notSeen4Weeks },
    { id: "unalloc", label: "No case manager", n: f.unallocated },
  ];
  return (
    <>
      <ScrollRow rowClassName={p.chips} role="group" aria-label="Show">
        {chips.map((c) => (
          <button
            key={c.id}
            type="button"
            className={p.chip}
            aria-pressed={filter === c.id}
            onClick={() => setMidlandCaseloadFilter(c.id)}
          >
            <b className={p.mono}>{c.n}</b>
            {c.label}
          </button>
        ))}
      </ScrollRow>
      <div className={p.two}>
        <label className={p.field}>
          <Search size={16} aria-hidden="true" />
          <SrOnly>Find a client</SrOnly>
          <input
            type="search"
            autoComplete="off"
            placeholder="Find a client"
            value={find}
            onChange={(e) => setFind(e.target.value)}
          />
        </label>
        <label className={p.field}>
          <SrOnly>Case manager</SrOnly>
          <select value={cm} onChange={(e) => setCm(e.target.value)}>
            <option value="">Case manager</option>
            {STAFF.filter((s) => s.load).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
            <option value="psych">Psychiatrist only</option>
          </select>
          <ChevronDown size={16} aria-hidden="true" />
        </label>
      </div>
      <Card>
        <GroupHead
          title="Surname A to Z"
          hint={
            filter === "all" && !cm && !find.trim() ? `${f.caseload} clients` : `${rows.length} shown in this sample`
          }
        />
        <ul className={p.rows}>
          {(all ? rows : rows.slice(0, SHOWN)).map((c) => {
            const warn =
              (c.flags ?? []).some((flag) => flag === "notSeen" || flag === "ctoDue") || (!c.cm && !c.psychOnly);
            const who = c.cm ? staffName(c.cm) : c.psychOnly ? "Psychiatrist only" : "No case manager yet";
            return (
              <PhoneListRow
                key={c.u}
                as="li"
                leading={<StatusGlyph tone={warn ? "warning" : "neutral"} size={12} />}
                name={<Name n={c.n} u={c.u} />}
                meta={`${c.a} · ${who} · ${c.w === "h" ? `In ${c.where}` : c.legal === "CTO" ? `On a CTO, ${ctoWords(c)}` : c.legal}`}
                value={c.seen == null ? "Not yet" : `${c.seen}d`}
                time={c.nextD ? `Next ${c.nextD}` : c.next}
              />
            );
          })}
        </ul>
        {rows.length === 0 ? <EmptyState icon={Inbox} title="Nobody in this sample matches." /> : null}
        <More shown={SHOWN} total={rows.length} open={all} onToggle={() => setAll(!all)} />
      </Card>
    </>
  );
}

function HospitalSection({ onRecord }: { onRecord: () => void }) {
  const { INPATIENTS, IN_BED } = useMidlandDemo();
  const DISCHARGED = useMidlandDischarged();
  const live = useMidlandLiveFigures();
  return (
    <>
      <Card title="In hospital now" aside={<span className={p.small}>{live.datesPassed} dates passed</span>}>
        <ul className={p.rows}>
          {INPATIENTS.map((c) => {
            const b = IN_BED[c.n]!;
            return (
              <PhoneListRow
                key={c.u}
                as="li"
                leading={<StatusGlyph tone={b.passed || b.none ? "warning" : "neutral"} size={12} />}
                name={<Name n={c.n} u={c.u} />}
                meta={`${c.where} · ${c.cm ? staffName(c.cm) : "No case manager"} · ${b.none ? "No team contact" : b.contact}`}
                value={`${b.bed}d`}
                time={b.out === "Not set" ? "Out not set" : b.out.startsWith("Passed") ? b.out : `Out ${b.out}`}
              />
            );
          })}
        </ul>
      </Card>
      <Card title="Back home: 7-day follow-up">
        <ul className={p.rows}>
          {DISCHARGED.map((d) => (
            <PhoneListRow
              key={d.u}
              as="li"
              actNow={d.state === "due"}
              leading={
                <StatusGlyph
                  tone={
                    d.state === "due"
                      ? "danger"
                      : d.state === "seen"
                        ? "success"
                        : d.state === "dna"
                          ? "warning"
                          : "neutral"
                  }
                  size={12}
                />
              }
              name={<Name n={d.n} u={d.u} />}
              meta={`Left ${d.from} ${d.left} · ${staffName(d.cm)} · ${d.label}`}
              // D-192 (5): only Record is built; Open and Book are not, so those rows show no button.
              action={
                d.state === "due" || d.state === "dna"
                  ? {
                      label: "Record",
                      onAction: () => {
                        setMidlandFollowUpTarget(d.u);
                        onRecord();
                      },
                    }
                  : undefined
              }
            />
          ))}
        </ul>
      </Card>
    </>
  );
}

function ReferralsSection({ open }: { open: (index: number) => void }) {
  const { REFERRALS } = useMidlandDemo();
  const decisions = useMidlandDecisions();
  const answered = useAnsweredRows();
  const { openAllocate, allocateDialog } = useAllocateDialog(answered);
  const [pane, setPane] = useState<"q" | "s" | "h">("q");
  return (
    <>
      <Segmented
        label="Referrals"
        size="md"
        className={phone.segmented}
        value={pane}
        onChange={setPane}
        items={[
          { id: "q", label: "To answer", count: openReferrals(REFERRALS, decisions).length },
          { id: "s", label: "Sent", count: SENT.length },
          { id: "h", label: "Answered", count: f.answeredThisMonth + REFERRALS.filter((r) => decisions[r.id]).length },
        ]}
      />
      {pane === "q" ? (
        <Card>
          <GroupHead title="Oldest first" hint="answer within 3 days" />
          <ul className={p.rows}>
            {openReferrals(REFERRALS, decisions).map(({ r, index }) => (
              <li key={r.id} className={p.ref}>
                <div className={p.refHead}>
                  <span>
                    <b>{r.n}</b> <span className={p.mono}>{r.u}</span>
                    <span className={p.small}>
                      {r.a} · {r.lives}
                    </span>
                  </span>
                  <span className={r.over ? p.warnTime : p.mono}>
                    {r.over ? <StatusGlyph tone="warning" size={12} /> : null}
                    {r.since}
                  </span>
                </div>
                <div className={p.meta}>
                  <span>
                    <span className={p.lab}>From</span>
                    <b>{r.fromD}</b>
                    <span className={p.small}>{r.from}</span>
                  </span>
                  <span>
                    <span className={p.lab}>Asking for</span>
                    <b>{r.ask}</b>
                    <span className={p.small}>
                      {r.interp === "Not needed" ? `Needs ${r.needs.toLowerCase()}` : `Interpreter, ${r.interp}`}
                    </span>
                  </span>
                </div>
                <div className={p.refFoot}>
                  <span className={p.lab}>
                    {r.over ? `${r.over.replace(" overdue", "")} past its answer time` : `Answer by ${r.dueAt}`}
                  </span>
                  <Button size="sm" onClick={() => open(index)}>
                    Open<SrOnly> {r.n}</SrOnly>
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      ) : (
        <Card>
          <ul className={p.rows}>
            {pane === "s"
              ? SENT.map((s) => (
                  <PhoneListRow
                    key={s.u}
                    as="li"
                    name={<Name n={s.n} u={s.u} />}
                    meta={s.to}
                    value={s.state}
                    time={s.when}
                  />
                ))
              : // Answers saved on this device lead the list, as on the desktop view.
                answered.map((row) => (
                  <PhoneListRow
                    key={row.key}
                    as="li"
                    name={<Name n={row.n} u={row.u} />}
                    meta={`${row.ask} · ${row.by}`}
                    value={row.line}
                    time={row.when}
                    action={
                      row.accepted && row.to === null
                        ? { label: "Allocate", onAction: () => openAllocate(row.key) }
                        : undefined
                    }
                  />
                ))}
          </ul>
        </Card>
      )}
      {allocateDialog}
    </>
  );
}

function CliniciansSection() {
  const { STAFF } = useMidlandDemo();
  const day = useMidlandDay();
  return (
    <>
      <Card title="Today's cover" aside={<span className={p.small}>{day("Mon 2 Nov")}</span>}>
        <dl className={p.dl}>
          <div>
            <dt>Duty officer</dt>
            <dd>
              Byrne, Tom · <span className={p.mono}>4105</span>
            </dd>
          </div>
          <div>
            <dt>Intake</dt>
            <dd>
              Vance, Kara · <span className={p.mono}>4104</span>
            </dd>
          </div>
          <div>
            <dt>Doctor of the day</dt>
            <dd>
              Petrov, Dr L. · <span className={p.mono}>4103</span>
            </dd>
          </div>
          <div>
            <dt>Leave cover</dt>
            <dd>Mallard, Jodie for Walsh, Ewan</dd>
          </div>
        </dl>
      </Card>
      <Card title="Clinicians" aside={<span className={p.small}>{STAFF.length} on the team</span>}>
        <ul className={p.rows}>
          {STAFF.map((s) => {
            const [tone, label] = TODAY[s.today] ?? ["neutral", s.today];
            return (
              <PhoneListRow
                key={s.id}
                as="li"
                leading={<StatusGlyph tone={tone} size={12} />}
                name={s.name}
                meta={`${s.role} · ${label} · ${s.where}`}
                value={s.load ? `${s.load}/${s.cap}` : undefined}
              />
            );
          })}
        </ul>
      </Card>
    </>
  );
}

function ReferralSheet({
  index,
  onClose,
  openFull,
}: {
  index: number | null;
  onClose: () => void;
  openFull: () => void;
}) {
  const { REFERRALS, STAFF } = useMidlandDemo();
  const r = index === null ? null : REFERRALS[index]!;
  const { accept } = useAnswer(r?.n ?? "", r?.id);
  // F-53 (C28, design critique v2): the chosen case manager goes with Accept, as on the wide page
  // (`team-referrals.tsx`). The choice belongs to the referral it was made on.
  const [pick, setPick] = useState<{ referral: string; staffId: string } | null>(null);
  const referralKey = r ? (r.id ?? r.n) : "";
  const staffId = pick?.referral === referralKey ? pick.staffId : "";
  const caseManager = STAFF.find((s) => s.id === staffId)?.name;
  return (
    <PhoneSheet
      open={r !== null}
      onClose={onClose}
      title={r?.n ?? "Referral"}
      description={r ? `${r.u} · ${r.a} · ${r.lives}, ${r.catch.toLowerCase()}` : undefined}
      height="tall"
      primary={{
        label: "Accept for Midland",
        onAction: () => {
          if (r) accept(caseManager ? `Accepted. Case manager: ${caseManager}` : "Accepted, not allocated yet");
          onClose();
        },
      }}
      data-testid="ward-community-phone-demo-referral"
    >
      {r ? (
        <div className={p.sheetBody}>
          <div className={p.timecard}>
            <div className={p.refHead}>
              <span>
                <b className={p.mono}>{r.since}</b> waiting
              </span>
              {r.over ? (
                <span className={p.warnTime}>
                  <StatusGlyph tone="warning" size={12} />
                  {r.over.replace("overdue", "past")}
                </span>
              ) : null}
              <span className={p.tag}>{r.urgency}</span>
            </div>
            <span className={p.prog} aria-hidden="true">
              <i style={{ width: `${r.pct}%` }} />
            </span>
            <div className={p.meta}>
              <span>
                <span className={p.lab}>Received</span>
                {r.received}
              </span>
              <span>
                <span className={p.lab}>Answer by</span>
                {r.dueAt}
              </span>
            </div>
          </div>
          <div className={p.facts}>
            <span>
              <span className={p.lab}>From</span>
              <b>{r.fromD}</b>
              <span className={p.small}>{r.from}</span>
            </span>
            <span>
              <span className={p.lab}>Asking for</span>
              <b>{r.ask}</b>
              <span className={p.small}>{r.urgency}</span>
            </span>
            <span>
              <span className={p.lab}>Lives in</span>
              <b>{r.lives}</b>
              <span className={p.ok}>
                <Check size={12} aria-hidden="true" /> {r.catch}
              </span>
            </span>
            <span>
              <span className={p.lab}>Needs</span>
              <b>{r.needs}</b>
              <span className={p.small}>{r.legal}</span>
            </span>
          </div>
          <p className={p.why}>{r.why}</p>
          <button type="button" className={p.linkRow} onClick={openFull}>
            <FileText size={16} aria-hidden="true" />
            <span>
              <b>Full referral</b> · handover, documents, contacts and timeline
            </span>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
          <label className={p.pick}>
            <span>Case manager</span>
            <span className={p.field}>
              <select
                value={staffId}
                onChange={(event) => setPick({ referral: referralKey, staffId: event.target.value })}
                data-testid="ward-community-phone-demo-case-manager"
              >
                <option value="">Allocate later</option>
                {STAFF.filter((s) => s.load).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <ChevronDown size={16} aria-hidden="true" />
            </span>
          </label>
          <p className={p.small}>{r.fromD} is told when you accept.</p>
        </div>
      ) : null}
    </PhoneSheet>
  );
}

/** The Midland phone page: the band hero, the five sections and the referral sheet. */
export function MidlandPhone({
  section,
  open,
  onRecordContact,
  onReferFromTeam,
  onSwitchTeam,
}: {
  section: CommunityTeamSection;
  open: (section: CommunityTeamSection) => void;
  onRecordContact: () => void;
  onReferFromTeam: () => void;
  /** Opens Switch team from the bar's place line (Q158). Absent for a desk that sees its own team only. */
  onSwitchTeam?: (open: boolean) => void;
}) {
  const [sheet, setSheet] = useState<number | null>(null);
  const [full, setFull] = useState<number | null>(null);
  const switchTeam = useCallback(() => onSwitchTeam?.(true), [onSwitchTeam]);
  useRegisterWardBarPlaceSwitch(
    onSwitchTeam ? { label: "East Metro · Adult", actionLabel: "Switch team", onPress: switchTeam } : null,
  );
  const { REFERRALS } = useMidlandDemo();
  const toAnswer = openReferrals(REFERRALS, useMidlandDecisions()).length;
  if (full !== null) {
    return (
      <div className={phone.phone} data-testid="ward-community-phone">
        <ReferralPage index={full} go={setFull} back={() => setFull(null)} />
      </div>
    );
  }
  return (
    <div className={phone.phone} data-testid="ward-community-phone">
      {/* Page-top redesign (Josh, 9 Nov 2026): the shared top and the sections as folder tabs. */}
      <MidlandTop
        isPhone
        section={section}
        open={open}
        toAnswer={toAnswer}
        onRecordContact={onRecordContact}
        onReferFromTeam={onReferFromTeam}
        // Switch team stays on the bar's place line on a phone (Q158), so the top has no second one.
      />
      <div className={phone.body}>
        {section === "home" ? <HomeSection go={open} /> : null}
        {section === "caseload" ? <CaseloadSection /> : null}
        {section === "hospital" ? <HospitalSection onRecord={onRecordContact} /> : null}
        {section === "referrals" ? <ReferralsSection open={setSheet} /> : null}
        {section === "clinicians" ? <CliniciansSection /> : null}
        <p className={p.foot}>
          <span className={p.footTag}>Synthetic prototype</span> Invented people and numbers
        </p>
      </div>
      <ReferralSheet
        index={sheet}
        onClose={() => setSheet(null)}
        openFull={() => {
          setFull(sheet);
          setSheet(null);
        }}
      />
    </div>
  );
}
