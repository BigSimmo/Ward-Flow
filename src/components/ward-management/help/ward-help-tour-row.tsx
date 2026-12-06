"use client";

import dynamic from "next/dynamic";
import { withLoadRetry } from "@/components/ward-management/load-retry";
import { useEffect, useMemo, useRef, useState } from "react";

import { Check, Compass, Sparkles } from "lucide-react";

import { Button } from "@/components/wf";

import { readTourStep, type WardTourRole } from "./ward-help-store";
import { tourChapters, useTourDevice } from "./ward-tour-device";
import { useTourFacts } from "./ward-tour-facts";
import { fullTourSteps } from "./ward-tour-more-steps";
import s from "./ward-help-panel.module.css";

// The welcome cards load only when asked for again here.
const WardTourWelcome = dynamic(
  withLoadRetry(() => import("./ward-tour-welcome").then((m) => m.WardTourWelcome)),
  { ssr: false },
);

/**
 * Tours, one row in Help's How to (U50): where this desk's tour stopped, its chapters (a tick on those
 * walked), the desk tour, and the welcome cards again, played inline in the row.
 */
export function TourRow({ role, onTour }: { role: WardTourRole; onTour: () => void }) {
  const device = useTourDevice();
  const { facts } = useTourFacts(role);
  const steps = useMemo(() => fullTourSteps(role, device, facts), [role, device, facts]);
  const chapters = useMemo(() => tourChapters(steps), [steps]);
  const total = steps.length;
  // The tour's own saved place (`ward-help-store`), read once when Help opens.
  const [at] = useState(() => Math.min(readTourStep(role), Math.max(0, total - 1)));
  const [welcome, setWelcome] = useState(false);
  const linkRef = useRef<HTMLButtonElement>(null);
  const reopened = useRef(false);
  // "Not now" puts the cards away and focus back on the link that opened them.
  useEffect(() => {
    if (welcome) reopened.current = true;
    else if (reopened.current) linkRef.current?.focus();
  }, [welcome]);
  const minutes = Math.max(1, Math.round(((total - at) * (device === "phone" ? 12 : 15)) / 60));
  return (
    <div className={s.learnGroup} data-testid="ward-help-tour-row">
      <div className={s.learnRow}>
        <span className={s.tourIcon} aria-hidden="true">
          <Compass aria-hidden="true" strokeWidth={1.75} />
        </span>
        <div className={s.tourText}>
          <b>Desk tour</b>
          <span>
            Your desk: {at > 0 ? `stopped at ${at + 1} of ${total}` : `${total} short steps`} · about {minutes} min
          </span>
        </div>
        {/* Audit three #2 (Josh, 28 Nov 2026): Help has one filled Start, Show me around this screen
            (D-248). The Learn BedChart card's rows each end in one quiet button. */}
        <Button size="sm" onClick={onTour} data-testid="ward-help-view-tour">
          {at > 0 ? "Resume" : "Start"}
        </Button>
      </div>
      <ol
        className={`${s.tourChapters} ${s.learnChapters}`}
        aria-label="Chapters"
        data-testid="ward-help-tour-chapters"
      >
        {chapters.map((span) => {
          const done = span.start + span.count <= at;
          return (
            <li key={span.name} className={s.tourChapter} data-done={done ? "" : undefined}>
              {done ? <Check aria-hidden="true" strokeWidth={2.25} /> : null}
              {span.name}
              <span className={s.tourChapterCount}>
                {span.count}
                <span className="sr-only">
                  {span.count === 1 ? " step" : " steps"}
                  {done ? ", seen" : ""}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
      {/* Progress shows once the tour has begun: an empty bar at the start only adds noise. */}
      {at > 0 ? (
        <span className={s.segments} aria-hidden="true">
          <i style={{ width: `${Math.round((at / Math.max(1, total)) * 100)}%` }} />
        </span>
      ) : null}
      <div className={s.learnRow}>
        <span className={s.tourIcon} aria-hidden="true">
          <Sparkles aria-hidden="true" strokeWidth={1.75} />
        </span>
        <div className={s.tourText}>
          <b>Welcome tour</b>
          <span>The first-run cards, again</span>
        </div>
        {welcome ? null : (
          <Button ref={linkRef} size="sm" onClick={() => setWelcome(true)} data-testid="ward-help-tour-welcome">
            Replay
          </Button>
        )}
      </div>
      {welcome ? (
        <div className={s.tourWelcome}>
          <WardTourWelcome inline onStart={onTour} onClose={() => setWelcome(false)} />
        </div>
      ) : null}
    </div>
  );
}
