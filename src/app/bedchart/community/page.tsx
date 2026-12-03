import { redirect } from "next/navigation";

/** The proxy forwards this legacy index before streaming. Individual team addresses remain available. */
export default function CommunityIndexPage() {
  redirect("/bedchart/hub?tab=teams");
}
