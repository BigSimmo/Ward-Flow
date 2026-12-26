"use client";

// The Network page's "More figures" fold: the figures read less often, closed until asked for.

import { useEffect, useRef, type ReactNode } from "react";
import { ChevronDown, Layers } from "lucide-react";

import { Icon, IconTile } from "@/components/wf";
import styles from "./statistics-more-figures.module.css";

export function StatisticsMoreFigures({ parts, children }: { parts: readonly string[]; children: ReactNode }) {
  const fold = useRef<HTMLDetailsElement>(null);
  // A link to a card inside (#declines) opens the fold, so the link never lands on nothing.
  useEffect(() => {
    const reveal = () => {
      const target = document.getElementById(window.location.hash.slice(1));
      if (!target || !fold.current || fold.current.open || !fold.current.contains(target)) return;
      fold.current.open = true;
      target.scrollIntoView?.({ block: "start" });
    };
    reveal();
    window.addEventListener("hashchange", reveal);
    return () => window.removeEventListener("hashchange", reveal);
  }, []);
  const line = parts.join(", ");
  return (
    <details ref={fold} className={`${styles.fold} source-print`} data-testid="ward-statistics-more-figures">
      <summary className={styles.summary}>
        <IconTile icon={Layers} />
        <span className={styles.title}>More figures</span>
        <span className={styles.parts}>{line.charAt(0).toUpperCase() + line.slice(1)}</span>
        <Icon icon={ChevronDown} size={16} className={styles.chevron} />
      </summary>
      <div className={styles.body}>{children}</div>
    </details>
  );
}
