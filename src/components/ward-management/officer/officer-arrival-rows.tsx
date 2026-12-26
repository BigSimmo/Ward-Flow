"use client";

import { Button, SrOnly, StatusGlyph, Units, cx, durMinutes } from "@/components/wf";
import { formatInstantWithDay, splitDuration } from "@/components/ward-management/ward-clock";
import { transportEtaRemainingLabel } from "@/components/ward-management/ward-board-time-features";

import type { OfficerArrivalsContext } from "./officer-arrivals-card";
import own from "./officer-arrival-rows.module.css";
import styles from "./officer.module.css";
import { pastWardEta } from "./officer-screen-helpers";

/** One or two arrivals as plain rows with the full name; three or more keep the time chart. */
export function ArrivalRows({ ctx }: { ctx: OfficerArrivalsContext }) {
  const { arrivals, destinationLabelFor, isPhone, now, officerPatientName, openJob, originShortFor, umrnFor } = ctx;
  return (
    <ul className={own.rows} data-testid="ward-officer-arrival-rows">
      {arrivals.map(({ movement, eta, booked }) => {
        const isLate = pastWardEta(movement, now);
        const name = officerPatientName(movement);
        const press = {
          "aria-label": `Open the job: ${name} · ${umrnFor(movement)}, ${destinationLabelFor(movement)}`,
          onClick: () => openJob(movement.id),
        };
        return (
          <li key={movement.id} className={own.row}>
            {isPhone ? (
              <button type="button" className={cx(own.name, own.open)} {...press}>
                {name}
              </button>
            ) : (
              <strong className={own.name}>{name}</strong>
            )}
            <span className={own.route}>
              {originShortFor(movement)}
              <span aria-hidden="true"> → </span>
              <SrOnly> to </SrOnly>
              <span className={own.to}>{destinationLabelFor(movement)}</span>
            </span>
            <span className={own.when}>
              <span className={own.time}>
                <StatusGlyph tone={isLate ? "warning" : booked ? "neutral" : "info"} size={9} />
                <b>{formatInstantWithDay(eta, now)}</b>
              </span>
              <span className={isLate ? styles.warnText : undefined}>
                {isLate ? (
                  <Units>{`${durMinutes(Math.max(0, now - eta))} late`}</Units>
                ) : booked ? (
                  eta < now ? (
                    `Booking estimate passed ${splitDuration(now - eta)} ago`
                  ) : (
                    `Booking estimate · ${transportEtaRemainingLabel(eta, now)}`
                  )
                ) : (
                  transportEtaRemainingLabel(eta, now)
                )}
              </span>
            </span>
            {isPhone ? null : (
              <Button variant="sec" size="sm" {...press}>
                Open
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
