import type { ReactNode } from "react";

/** REG-163: the spoken words a tile's own line has not already said, so nothing is read twice. */
export function notYetSaid(stateLine: string, spoken: readonly string[]): string[] {
  const said = stateLine.split(" · ");
  return spoken.filter((word) => !said.includes(word));
}

/** REG-163: the bed grid is one Tab stop, so a screen reader is told how to move between beds. */
export function BedGridKeys({ id, children }: { id: string; children: ReactNode }) {
  return (
    <>
      <span id={id} hidden>
        Arrow keys move between beds
      </span>
      {children}
    </>
  );
}
