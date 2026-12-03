"use client";

/**
 * D-339 item 1: one line on Alerts when this device will not buzz with BedChart closed. Hidden when
 * phone alerts are on, and wherever they cannot apply (the local demo, a signed-out or other-role
 * desk, a browser with no push): those states come back from the hook as something other than the
 * three below.
 */
import { StatusGlyph } from "@/components/wf";
import { Button } from "@/components/wf";
import {
  PHONE_ALERTS_INSTALL_HINT,
  usePhoneAlertsSwitch,
} from "@/components/ward-management/shell/use-phone-alerts-switch";

import styles from "./alerts.module.css";

export function phoneOffLineWords(state: string): string | null {
  if (state === "off") return "Phone alerts are off on this device.";
  if (state === "denied") return "Phone alerts are blocked in this browser's settings.";
  if (state === "install") return PHONE_ALERTS_INSTALL_HINT;
  return null;
}

export function AlertsPhoneOffLine() {
  const { state, turnOn } = usePhoneAlertsSwitch();
  const words = phoneOffLineWords(state);
  if (!words) return null;
  return (
    <div className={styles.feedbackLine} role="status" data-testid="alerts-phone-off-line">
      <StatusGlyph tone="warning" />
      <span className={styles.feedbackText}>{words}</span>
      {state === "off" ? (
        <Button size="sm" variant="sec" onClick={turnOn}>
          Turn on
        </Button>
      ) : null}
    </div>
  );
}
