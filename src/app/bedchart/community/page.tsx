import { redirect } from "next/navigation";

/**
 * PL1 (Josh, 3 Nov 2026): Community folded into Places as its Catchments tab and left the sidebar.
 * `src/proxy.ts` (`staticRouteRedirects`) redirects `/bedchart/community` before layout/loading
 * stream; this page stays as a backstop so old links and a coordinator who trims a team id from
 * the address bar still land on the list. Each team's own page stays at `community/[teamId]`.
 * The literal path matches `PLACES_CATCHMENTS_HREF` in `hub/places-hrefs.ts`.
 */
export default function CommunityIndexPage() {
  redirect("/bedchart/hub/catchments");
}
