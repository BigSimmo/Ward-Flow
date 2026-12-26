"use client";

import { useId, useState, type ComponentProps } from "react";
import { ChevronDown } from "lucide-react";

import { useIsPhone } from "@/components/wf";

import { StatCardR } from "./statistics-redesign-parts";
import s from "./statistics-weekly-fold.module.css";

type WeeklyCardProps = ComponentProps<typeof StatCardR> & {
  /** The one line under the title while the card is folded on a phone. */
  fold: string;
};

/**
 * F50: one of the weekly report's lower cards. On a phone it is a row that opens when tapped, inside
 * the one card `WeeklyFolds` draws; anywhere wider it is the usual statistics card.
 */
export function WeeklyCard({ fold, ...card }: WeeklyCardProps) {
  return useIsPhone() ? <FoldedCard fold={fold} {...card} /> : <StatCardR {...card} />;
}

function FoldedCard({ fold, id, title, meta, aside, foot, className, children, ...rest }: WeeklyCardProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <section className={s.fold} aria-labelledby={id} data-ward-primitive="panel" {...rest}>
      <h2 className={s.head}>
        <button
          type="button"
          className={s.button}
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((value) => !value)}
        >
          <span>
            <span id={id} className={s.title}>
              {title}
            </span>
            <span className={s.summary}>{fold}</span>
          </span>
          <ChevronDown className={s.chevron} size={16} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </h2>
      <div id={panelId} className={className} hidden={!open}>
        {meta && meta !== fold ? <p className={s.meta}>{meta}</p> : null}
        {aside ? <div className={s.tools}>{aside}</div> : null}
        {children}
        {foot}
      </div>
    </section>
  );
}

/** The one card the folded rows sit in on a phone; draws nothing of its own anywhere wider. */
export function WeeklyFolds({ children }: { children: React.ReactNode }) {
  return useIsPhone() ? <div className={s.folds}>{children}</div> : <>{children}</>;
}
