/**
 * G-01 mock-up (5 Dec 2026): one Statistics page with a scope picker. The scope is one query value
 * on `/bedchart/statistics`: `service:<name>`, `ward:<id>`, `ed:<id>` or `team:<slug>`. No value means
 * the whole network. The old per-place addresses redirect here (`statistics-scope-redirect.ts`).
 */
export type StatisticsScopeKind = "service" | "ward" | "ed" | "team";
export type StatisticsScope = { kind: StatisticsScopeKind; id: string };

const KINDS: readonly StatisticsScopeKind[] = ["service", "ward", "ed", "team"];

export function parseStatisticsScope(raw: string | string[] | undefined): StatisticsScope | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) return null;
  const at = value.indexOf(":");
  if (at < 1) return null;
  const kind = value.slice(0, at) as StatisticsScopeKind;
  const id = value.slice(at + 1);
  return KINDS.includes(kind) && id.length > 0 && id.length <= 120 ? { kind, id } : null;
}

export function statisticsScopeValue(scope: StatisticsScope | null): string {
  return scope ? `${scope.kind}:${scope.id}` : "";
}

/** The one Statistics address for a scope (the whole network when `scope` is null). */
export function statisticsScopeHref(scope: StatisticsScope | null, browse?: string): string {
  const query = new URLSearchParams();
  if (scope) query.set("scope", statisticsScopeValue(scope));
  if (browse) query.set("browse", browse);
  const text = query.toString();
  return text ? `/bedchart/statistics?${text}` : "/bedchart/statistics";
}
