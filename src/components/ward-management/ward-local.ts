import type { HealthService } from "@/components/ward-management/ward-model-vocabulary";
import type { HomeRegion } from "@/components/ward-management/ward-model-referral-parts";
import { siteByCode } from "@/components/ward-management/ward-sites";

/**
 * REG-131 (Josh, 26 Dec 2026): the small "Local" mark on a ward in the person's own catchment or
 * home region. A fact beside the ward, never an order: every list keeps the network's fixed order.
 */

/** Where a person is from, as far as the record says. A part nobody recorded is left out. */
export type HomeCatchment = {
  readonly region?: HomeRegion;
  /** The health service of the person's confirmed catchment. */
  readonly service?: HealthService;
};

/** The home region each country hospital stands in. Metro hospitals are matched by health service. */
export const COUNTRY_SITE_REGION: Readonly<Record<string, HomeRegion>> = {
  ALB: "Great Southern",
  BUN: "South West",
  BRM: "Kimberley",
  GER: "Mid West",
};

/**
 * Whether the ward at this site is the person's local one. WACHS covers most of the state, so a
 * country ward is local by home region only, never because it shares the country service. With
 * nothing recorded, or a country region beside a metro service, no metro ward is marked.
 */
export function wardIsLocal(siteCode: string, home: HomeCatchment): boolean {
  const countryRegion = COUNTRY_SITE_REGION[siteCode];
  if (countryRegion) return home.region === countryRegion;
  const metroHome = home.region === undefined || home.region === "Perth Metropolitan" || home.region === "Peel";
  return metroHome && home.service !== undefined && siteByCode(siteCode)?.service === home.service;
}
