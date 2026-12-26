"use client";

import { WardNotFoundBody } from "@/components/ward-management/shell/ward-not-found";
import { useCanOpenHref, useDeskHomeHref } from "@/components/ward-management/shell/ward-access";
import { patientSearchHref } from "@/components/ward-management/shell/ward-facade";
import { useWardBarPageTitle } from "@/components/ward-management/shell/ward-bar-page-tools";
import { usePathname } from "next/navigation";

/**
 * The Ward Flow 404's words and ways on (PR #1474 review): Home is the desk's own home
 * (`homeHrefFor`), and the patient search shows only to a desk that can open it, so an executive or
 * admin desk is never offered a link to a screen its role does not have.
 */
export function WardFlowNotFoundBody() {
  const home = useDeskHomeHref();
  const canOpen = useCanOpenHref();
  // Audit four #82: the header names the page, not "BedChart".
  useWardBarPageTitle(usePathname() ?? "", "Page not found");
  return (
    <WardNotFoundBody
      title="We could not find that page"
      list={{ href: home, label: "Home" }}
      search={canOpen(patientSearchHref()) ? undefined : null}
    >
      The link may be old or mistyped. Go back to carry on.
    </WardNotFoundBody>
  );
}
