import type { AcceptFact } from "@/components/ward-management/accept-facts";
import { cx } from "@/components/wf";

import styles from "./accept-facts-list.module.css";

/**
 * The five accept facts as a short labelled list (clinical sitting 26 Dec 2026, Q4). Hand it
 * `acceptFacts(...)`; for a movement already on the board use `MovementAcceptFacts`.
 */
export function AcceptFactsList({
  facts,
  boxed = false,
  testId = "accept-facts",
}: {
  facts: readonly AcceptFact[];
  /** Its own quiet box, for a card. Rows and dialogs leave it off. */
  boxed?: boolean;
  testId?: string;
}) {
  return (
    <dl className={cx(styles.list, boxed ? styles.boxed : undefined)} data-testid={testId}>
      {facts.map((fact) => (
        <div key={fact.key} style={{ display: "contents" }}>
          <dt>{fact.label}</dt>
          <dd data-fact={fact.key} data-recorded={fact.recorded ? "true" : "false"}>
            {fact.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
