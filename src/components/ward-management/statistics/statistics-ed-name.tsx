"use client";

import { SrOnly } from "@/components/wf";
import { edById, edShortName } from "@/components/ward-management/ward-sites";
import { WardCodePeek } from "@/components/ward-management/ward-code-peek";

type NamedEd = { id: string; name?: string; siteCode?: string };

/** The full ED name, from the directory where the caller only holds a shortened one. */
export function edFullName(ed: NamedEd): string {
  return edById(ed.id)?.name ?? ed.name ?? "";
}

/**
 * F49: an ED in a statistics chart or list, by its one short name ("RPH ED", `edShortName`). The full
 * name shows on hover or a tap and is read out after the short one.
 */
export function EdName({ ed }: { ed: NamedEd }) {
  const short = edShortName(ed);
  const full = edFullName(ed);
  if (!full || full === short) return <>{short}</>;
  return (
    <>
      <WardCodePeek code={short} name={full} />
      <SrOnly>{` (${full})`}</SrOnly>
    </>
  );
}
