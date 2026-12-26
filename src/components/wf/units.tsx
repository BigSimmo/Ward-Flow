import type { ReactNode } from "react";
import { cx } from "./cx";
import styles from "./units.module.css";

/**
 * A duration with quiet units: `<Units>{durMinutes(w)}</Units>` (Josh, 26 Dec 2026). The text is
 * unchanged, so it reads and copies as the plain string. Any other words pass through as they are.
 */
export function Units({ children }: { children: string }) {
  const parts = children.split(/(\d) (d|h|min|s)\b/);
  if (parts.length === 1) return children;
  return (
    <span>
      {parts.map((part, i) =>
        i % 3 === 2 ? (
          <small key={i} className={styles.u}>
            {` ${part}`}
          </small>
        ) : (
          part
        ),
      )}
    </span>
  );
}

const EMPTY_WORDS = new Set<ReactNode>(["None", "none", "Too few"]);
const ZEROS = new Set<ReactNode>([0, "0", "0%", "–", "—"]);

/**
 * A figure that may be zero or empty: `<Quiet>{count}</Quiet>` prints 0, "None" and "Too few" in
 * grey and leaves every real figure as it is (Josh, 26 Dec 2026).
 */
export function Quiet({ children }: { children: ReactNode }) {
  const word = EMPTY_WORDS.has(children);
  if (!word && !ZEROS.has(children)) return children;
  return <span className={cx(styles.quiet, word && styles.quietWord)}>{children}</span>;
}
