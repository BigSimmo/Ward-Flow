import { Badge } from "@/components/wf";
import { wardIsLocal, type HomeCatchment } from "@/components/ward-management/ward-local";

/** REG-131: the small "Local" mark after a ward's name. Draws nothing for a ward that is not local. */
export function LocalMark({ siteCode, home }: { siteCode: string; home: HomeCatchment }) {
  return wardIsLocal(siteCode, home) ? (
    <>
      {" "}
      <Badge size="sm">Local</Badge>
    </>
  ) : null;
}
