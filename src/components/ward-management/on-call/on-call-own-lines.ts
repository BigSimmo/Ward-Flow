import { communityTeamSlug } from "@/components/ward-management/community/community-derivations";
import { contactDecisionFor } from "@/components/ward-management/community/community-team-contact-mapping";
import { wardPlaceLookup } from "@/components/ward-management/ward-access-places";
import type { WardAccess } from "@/components/ward-management/ward-role-access";
import { isAnswering, type CoverDays, type DirectoryEntry, type DirectoryService } from "./on-call-directory";

/** REG-49: the health service a community team's desk belongs to. Every other desk has none. */
export function ownLineService(access: WardAccess): DirectoryService | undefined {
  if (access.scope.kind !== "team") return undefined;
  return wardPlaceLookup([]).teamService?.(communityTeamSlug(access.scope.teamName));
}

/**
 * REG-49: a community team's own Key lines: its team phone, its service's bed flow, consultant and
 * executive, any psychiatrist on call for the region its name gives, and the crisis line that answers
 * there. Lines answering now come first, so at night the first line shown is one that will pick up.
 */
export function ownLineIds(
  teamName: string,
  serviceKey: string,
  entries: readonly DirectoryEntry[],
  minute: number,
  days: CoverDays,
): string[] {
  // The desk says "Midland"; the directory names the service ("Midland Community Mental Health
  // Service"). The owner's decided pairing says which is which; nothing is guessed from the words.
  const serviceName = contactDecisionFor(teamName)?.serviceName;
  const own = entries.filter(
    (entry) =>
      (entry.section === "community" && (entry.name === teamName || entry.name === serviceName)) ||
      (entry.id.startsWith("wachs-rp-") && teamName.includes(entry.place)),
  );
  const ids = [
    ...own.map((entry) => entry.id),
    `${serviceKey}-bfc`,
    `${serviceKey}-scon`,
    `${serviceKey}-exec`,
    serviceKey === "wachs" ? "sw-rural" : "sw-mherl",
  ];
  const answers = (id: string) => {
    const entry = entries.find((candidate) => candidate.id === id);
    return entry !== undefined && isAnswering(entry, minute, days);
  };
  return [...ids.filter(answers), ...ids.filter((id) => !answers(id))];
}
