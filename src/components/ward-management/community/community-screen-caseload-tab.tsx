/*
 * The community team screen's fourth desktop list: the caseload and recorded community treatment
 * orders.
 *
 * Split out of `community-screen.tsx` (fix list 2.5 and 9.6, 15 Oct 2026) as a pure refactor:
 * the markup, text, class names and behaviour are unchanged. Comments moved with the code, so
 * "this file" or "this screen" in them still means the community team screen as a whole.
 */

import { Clock } from "lucide-react";
import { useId } from "react";
import { NAME_NOT_RECORDED, UMRN_NOT_RECORDED } from "@/components/ward-management/ward-patient-resolver";
import { legalFormName } from "@/components/ward-management/ward-legal-forms";
import { EmptyState } from "@/components/wf";
import styles from "./community.module.css";
import { DEMO_COMMUNITY_CASELOAD } from "./community-demo-cohort";
import { caseloadStatutoryFormCode, caseloadRecordedExpiryLabel } from "./community-screen-helpers";
import type { CommunityScreenView } from "./community-screen";
import { useOptionalWardFlowSelect } from "@/components/ward-management/ward-flow-provider";

/** Tab 4: the caseload and recorded community treatment orders. */
export function CommunityScreenCaseloadTab({ view }: { view: CommunityScreenView }) {
  const baseId = useId();
  const dayZero = useOptionalWardFlowSelect("dayZero")?.dayZero;
  const {
    now,
    team,
    setActiveDrawer,
    setSelectedPatientId,
    caseloadFilter,
    setCaseloadFilter,
    isDemoMode,
    demoVisibleCaseload,
    caseloadRows,
    form5ACount,
    form5BCount,
    visibleCaseload,
    activeTab,
    phonePerson,
    phoneName,
  } = view;
  return (
    <div
      className={activeTab === "tab-caseload" ? styles.tabPanelActive : styles.tabPanelHidden}
      id="tab-caseload"
      role="tabpanel"
      aria-labelledby="tabBtn-caseload"
    >
      {isDemoMode ? (
        <>
          <div className={styles.filterToolbar}>
            <div className={styles.filterChipsGroup}>
              <button
                type="button"
                className={styles.chipFilterBtn}
                aria-pressed={caseloadFilter === "all"}
                onClick={() => setCaseloadFilter("all")}
              >
                <span>All active caseload</span>
                <span className={styles.badgePill} id={`${baseId}-demo-chipAllCaseloadBadge`}>
                  {DEMO_COMMUNITY_CASELOAD.length}
                </span>
              </button>
              <button
                type="button"
                className={styles.chipFilterBtn}
                aria-pressed={caseloadFilter === "cto" || caseloadFilter === "5A"}
                onClick={() => setCaseloadFilter("cto")}
              >
                <span>Active CTO (Form 5A)</span>
                <span className={`${styles.badgePill} ${styles.inkGood}`} id={`${baseId}-demo-chipCtoBadge`}>
                  {DEMO_COMMUNITY_CASELOAD.filter((c) => c.category.includes("cto")).length}
                </span>
              </button>
              <button
                type="button"
                className={styles.chipFilterBtn}
                aria-pressed={caseloadFilter === "high"}
                onClick={() => setCaseloadFilter("high")}
              >
                <span>Assertive outreach</span>
                <span className={styles.badgePill} id={`${baseId}-demo-chipHighAcuityBadge`}>
                  {DEMO_COMMUNITY_CASELOAD.filter((c) => c.category.includes("high")).length}
                </span>
              </button>
              <button
                type="button"
                className={styles.chipFilterBtn}
                aria-pressed={caseloadFilter === "depot"}
                onClick={() => setCaseloadFilter("depot")}
              >
                <span>Depot clinic due</span>
                <span className={styles.badgePill} id={`${baseId}-demo-chipDepotBadge`}>
                  {DEMO_COMMUNITY_CASELOAD.filter((c) => c.category.includes("depot")).length}
                </span>
              </button>
            </div>
            <div className={styles.filterMeta}>
              <span id={`${baseId}-demo-caseloadSectorNote`}>{team.name} / sector catchment</span>
            </div>
          </div>

          <div className={styles.cardPanel}>
            <div className={styles.panelHead}>
              <h2 className={styles.panelTitle}>
                <Clock size={16} strokeWidth={1.75} aria-hidden="true" />
                <span id={`${baseId}-demo-caseloadTitle`}>
                  Community treatment orders (Form 5A) &amp; assertive outreach caseload
                </span>
              </h2>
              <span className={styles.badgePill} id={`${baseId}-demo-caseloadHeadBadge`}>
                {demoVisibleCaseload.length} active records
              </span>
            </div>
            <div className={styles.tableScroll}>
              <table
                className={styles.table}
                id={`${baseId}-demo-caseloadTable`}
                aria-labelledby={`${baseId}-demo-caseloadTitle`}
              >
                <thead>
                  <tr>
                    <th scope="col">UMRN / patient</th>
                    <th scope="col">Age / sex</th>
                    <th scope="col">Statutory status</th>
                    <th scope="col">Care plan tier</th>
                    <th scope="col">Key clinician</th>
                    <th scope="col">Last contact</th>
                    <th scope="col">Next scheduled contact / review</th>
                    <th scope="col" className={styles.cellEnd}>
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {demoVisibleCaseload.map((row) => (
                    <tr
                      key={row.id}
                      data-cat={row.category}
                      onClick={() => {
                        setSelectedPatientId(row.patientId);
                        setActiveDrawer("pxDrawer");
                      }}
                      className={styles.clickable}
                    >
                      <td>
                        <b>{row.umrn}</b>
                      </td>
                      <td>{row.ageSex}</td>
                      <td>
                        <span className={`${styles.statusPillBadge} ${styles[row.statutoryTone]}`}>
                          {row.statutoryStatus}
                        </span>
                      </td>
                      <td>{row.tier}</td>
                      <td>{row.keyClinician}</td>
                      <td>{row.lastContact}</td>
                      <td>{row.nextReview}</td>
                      <td className={styles.cellEnd} onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          className={styles.btnSmSec}
                          onClick={() => {
                            setSelectedPatientId(row.patientId);
                            setActiveDrawer("pxDrawer");
                          }}
                        >
                          Open record
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : null}

      {/* ── Active Caseload & CTO Statutory Register Table ── */}
      <div style={{ display: isDemoMode ? "none" : "block" }} aria-hidden={isDemoMode ? "true" : undefined}>
        <section className={styles.caseloadSection} id="section-caseload" aria-label="Active caseload (synthetic)">
          <div className={styles.caseloadHead}>
            <h3 className={styles.caseloadTitle}>
              <span id={`${baseId}-caseloadTitle`}>Active caseload (synthetic)</span>
              <span id={`${baseId}-caseloadHeadBadge`} className={styles.badgePill}>
                {caseloadRows.length} {caseloadRows.length === 1 ? "patient" : "patients"}
              </span>
              <span id={`${baseId}-caseloadSectorNote`} className={styles.displayNone}>
                {team.name}
              </span>
              <span id={`${baseId}-chipDepotBadge`} className={styles.displayNone}>
                Depot
              </span>
              <span id={`${baseId}-chipHighAcuityBadge`} className={styles.displayNone}>
                Assertive outreach
              </span>
            </h3>
            <div className={styles.filterChipsGroup}>
              <button
                type="button"
                className={styles.chipFilterBtn}
                aria-pressed={caseloadFilter === "all"}
                onClick={() => setCaseloadFilter("all")}
              >
                <span>All active</span>
                <span id={`${baseId}-chipAllCaseloadBadge`} className={styles.badgePill}>
                  {caseloadRows.length}
                </span>
              </button>
              <button
                type="button"
                className={styles.chipFilterBtn}
                aria-pressed={caseloadFilter === "5A"}
                onClick={() => setCaseloadFilter("5A")}
              >
                <span>Recorded Form 5A</span>
                <span id={`${baseId}-chipCtoBadge`} className={styles.badgePill}>
                  {form5ACount}
                </span>
              </button>
              <button
                type="button"
                className={styles.chipFilterBtn}
                aria-pressed={caseloadFilter === "5B"}
                onClick={() => setCaseloadFilter("5B")}
              >
                <span>Recorded Form 5B</span>
                <span className={styles.badgePill}>{form5BCount}</span>
              </button>
            </div>
          </div>
          <div className={styles.tableScroll}>
            <table
              id={`${baseId}-caseloadTable`}
              className={styles.table}
              aria-labelledby={`${baseId}-caseloadTitle`}
              data-testid="ward-community-caseload-table"
            >
              <thead>
                <tr>
                  <th scope="col">Person</th>
                  <th scope="col">Statutory status</th>
                  <th scope="col">End time</th>
                  <th scope="col">Follow-up</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleCaseload.length === 0 ? (
                  <tr>
                    <td colSpan={5}>
                      <EmptyState
                        testId="ward-community-caseload-empty"
                        title={
                          caseloadFilter === "all"
                            ? "No accepted follow-up or matched admission is on this team's caseload yet."
                            : `No recorded Form ${caseloadFilter} on this team's caseload.`
                        }
                      />
                    </td>
                  </tr>
                ) : (
                  visibleCaseload.map((row) => {
                    const formCode = caseloadStatutoryFormCode(row);
                    const formLabel = formCode ? legalFormName({ code: formCode }) : "No form recorded";
                    const expiryLabel = caseloadRecordedExpiryLabel(row, now, dayZero);
                    const formTone = formCode === "5A" || formCode === "5B" ? "danger" : formCode ? "warn" : "neutral";
                    return (
                      <tr key={row.key} data-testid={`ward-community-caseload-${row.referralId}`}>
                        <td>
                          <strong>
                            {row.patientId === undefined || row.patientId === null
                              ? "No person on file"
                              : phoneName(phonePerson(row.patientId), NAME_NOT_RECORDED)}
                          </strong>
                          {/* The age band sits under the person, as the v6 table carries it. */}
                          <span className={styles.caseloadMeta}>
                            {row.umrn ?? UMRN_NOT_RECORDED} · {row.ageBand}
                          </span>
                        </td>
                        <td>
                          <span className={styles.statusPillBadge} data-tone={formTone}>
                            {formLabel}
                          </span>
                        </td>
                        <td>{expiryLabel}</td>
                        <td>{row.addressingState === "accepted" ? "Referral accepted" : "From matched admission"}</td>
                        <td>
                          {row.patientId !== undefined ? (
                            <button
                              type="button"
                              className={styles.btnSmSec}
                              onClick={() => {
                                setSelectedPatientId(row.patientId!);
                                setActiveDrawer("pxDrawer");
                              }}
                            >
                              View record
                            </button>
                          ) : (
                            <span className={styles.footnote}>No record without a person on file.</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
