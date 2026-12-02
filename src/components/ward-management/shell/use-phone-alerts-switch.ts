"use client";

/**
 * D-330 item 1: the one "turn phone alerts on" action, for the sign-in prompt and the Alerts screen
 * line. It runs the same flow as the Settings "Alerts on this device" switch (`changeDeviceAlerts`),
 * so the answer to the browser, the toast and the server record all match.
 */
import { useCallback, useRef } from "react";

import { changeDeviceAlerts } from "@/components/ward-management/settings/settings-device-alerts";
import { useOptionalToast } from "@/components/wf";

import {
  enableActNowNotifications,
  notificationSupport,
  setActNowNotificationPreference,
} from "./ward-act-now-notifications";
import { phonePushRow, type PhonePushState } from "./ward-phone-push";
import { usePhonePush } from "./ward-phone-push-switch";

export function usePhoneAlertsSwitch(): { state: PhonePushState; turnOn: () => void } {
  const [state, setPhone] = usePhonePush();
  const toast = useOptionalToast();
  const wanted = useRef<boolean | null>(null);
  const turnOn = useCallback(() => {
    void changeDeviceAlerts(true, {
      phone: phonePushRow(state),
      wanted,
      setBrowserPreference: setActNowNotificationPreference,
      enableBrowser: enableActNowNotifications,
      onPermission: () => {
        notificationSupport();
      },
      setPhone,
      toast: (title) => toast?.push({ tone: "info", title, duration: 3200 }),
    });
  }, [state, setPhone, toast]);
  return { state, turnOn };
}

/** The iPhone words, the same as Settings' "Add to Home Screen" row. */
export const PHONE_ALERTS_INSTALL_HINT =
  "Add BedChart to your Home Screen to get phone alerts: tap Share, then Add to Home Screen.";
