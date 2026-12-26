"use client";

/**
 * REG-73: who gave, removed or declined which role, and when, under Governance's Access log. The
 * signed-in site reads the server's own record (`readRoleChanges`), each desk its own place only. The
 * demo keeps no server record, so it reads the roles and requests held in this tab. Accounts show as
 * they do in Staff access; nobody is named.
 */
import { useContext, useMemo } from "react";
import { UserPlus } from "lucide-react";

import { Card, CardBody, CardHead, StateLine } from "@/components/wf";
import { agoText } from "@/components/ward-management/ward-ago-text";
import { formatDatedMoment, type Instant } from "@/components/ward-management/ward-clock";
import { managesAccess } from "@/components/ward-management/ward-access-admin";
import { ACCESS_ROLE_LABELS, type WardAccess } from "@/components/ward-management/ward-role-access";
import { useUnscopedWardFlow } from "@/components/ward-management/shell/ward-access";
import {
  DEMO_ADMIN_ID,
  demoStaffLabel,
  useLocalAccessAdmin,
} from "@/components/ward-management/shell/ward-access-admin-store";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { accessPlaceLabel } from "@/components/ward-management/shell/ward-access-labels";
import { SharedAccessContext } from "../shell/ward-shared-access-context";
import { useSharedRoleChanges, type RoleChange } from "./access-shared-source";

import styles from "./access-settings.module.css";

/** The server ends a role and a cover the same way, so one line covers both. */
const WHAT: Record<string, string> = {
  ACCESS_GRANT: "Role given",
  ACCESS_APPROVE: "Role approved",
  ACCESS_COVER: "Cover given",
  ACCESS_REVOKE: "Role or cover ended",
  ACCESS_DECLINE: "Request declined",
};

function demoChanges(admin: ReturnType<typeof useLocalAccessAdmin>): RoleChange[] {
  const row = (id: string, action: string, by: string, who: string, access: WardAccess, at: Instant): RoleChange => ({
    id,
    action,
    by,
    who,
    access,
    at,
  });
  return admin.memberships
    .flatMap((role) => [
      row(`${role.id}-given`, "ACCESS_GRANT", role.grantedBy, role.actorId, role.access, role.grantedAt),
      ...(role.revokedAt === null
        ? []
        : [row(`${role.id}-ended`, "ACCESS_REVOKE", DEMO_ADMIN_ID, role.actorId, role.access, role.revokedAt)]),
    ])
    .sort((left, right) => (right.at ?? 0) - (left.at ?? 0));
}

/** Only a desk that manages roles is sent these: the access admin and the statewide coordinator. */
export function RoleChangeLog() {
  return managesAccess(useEffectiveWardAccess()) ? <RoleChanges /> : null;
}

function RoleChanges() {
  const { units, now, dayZero } = useUnscopedWardFlow();
  const context = useContext(SharedAccessContext);
  const shared = useSharedRoleChanges(context, now, dayZero);
  const admin = useLocalAccessAdmin(now);
  const demo = useMemo(() => (context ? [] : demoChanges(admin)), [context, admin]);
  const changes = shared ? shared.changes : demo;
  const label = shared ? shared.label : demoStaffLabel;
  return (
    <Card id="role-changes" data-testid="ward-role-change-log">
      <CardHead title="Role changes" icon={UserPlus} meta={`${changes.length} shown`} />
      <CardBody flush>
        <p className={styles.empty}>
          {shared
            ? "Roles and cover given, ended or declined in your place, newest first. Pages a desk was refused are not recorded."
            : "Demo only: the demo staff’s roles, held for this tab only. Declined requests and refused pages are not recorded."}
        </p>
        {shared?.problem ? (
          <StateLine
            kind="error"
            compact
            title="Role changes could not be read from the server. Open this page again to retry."
          />
        ) : shared?.loading ? (
          <p className={styles.empty} role="status">
            Reading from the server.
          </p>
        ) : changes.length === 0 ? (
          <p className={styles.empty}>No role changes recorded.</p>
        ) : (
          <ul className={styles.list}>
            {changes.map((change) => (
              <li key={change.id} className={styles.row} data-testid="ward-role-change-row">
                <span className={styles.who}>
                  <span className={styles.name}>
                    {WHAT[change.action] ?? "Role changed"}
                    {change.access
                      ? `: ${ACCESS_ROLE_LABELS[change.access.role]}, ${accessPlaceLabel(change.access, units)}`
                      : ""}
                  </span>
                  <span className={styles.meta}>
                    {change.who === null ? "Account not recorded" : label(change.who)}. By {label(change.by)},{" "}
                    {change.at === null
                      ? "time not sent"
                      : `${formatDatedMoment(change.at, dayZero)}, ${agoText(Math.max(0, now - change.at))}`}
                    .
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  );
}
