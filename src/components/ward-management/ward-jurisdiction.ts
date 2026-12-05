import { WARD_TIME_ZONE } from "@/lib/ward-time-zone";

/**
 * The one place that names the jurisdiction Ward Flow is set in (admin audit, 1 Dec 2026: "WA is
 * hard-coded"). Wording and values are exactly what the screens already said; this only gives them
 * one home, so a different jurisdiction changes here rather than across components. Site names and
 * other WA data stay as data (`ward-sites.ts`).
 */

/** The short place name shown beside the scenario day. */
export const JURISDICTION_LABEL = "WA";

/** The jurisdiction's time zone: the app's one zone (`ward-time-zone.ts`). */
export const JURISDICTION_TIME_ZONE = WARD_TIME_ZONE;

/** The mental health law's short name, as the legal status rows and triage decision say it. */
export const MENTAL_HEALTH_ACT_LABEL = "Mental Health Act";

/** The same law with its year, as the guidance lines and code comments name it. */
export const MENTAL_HEALTH_ACT_FULL_NAME = `${MENTAL_HEALTH_ACT_LABEL} 2014`;
