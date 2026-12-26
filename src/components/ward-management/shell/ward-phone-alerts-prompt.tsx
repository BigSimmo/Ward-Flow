"use client";

/**
 * D-339 item 1: the idle lock and every sign-out turn this phone's alerts off (releasePhonePush), so
 * each sign-in on a device that could receive them asks once: "Turn phone alerts on for this desk?"
 * A small toast with "Turn on" and "Not now", never a modal. Only a signed-in desk whose role hears
 * phone alerts reaches the "connected" state (ward-shared-access.tsx), so other desks are never asked.
 * On an iPhone in a Safari tab the toast gives the Home Screen words instead of a Turn on button.
 * Renders nothing.
 */
import { useContext, useEffect, useRef } from "react";

import { useOptionalToast } from "@/components/wf";

import { PHONE_ALERTS_INSTALL_HINT, usePhoneAlertsSwitch } from "./use-phone-alerts-switch";
import { usePhoneDeskWords } from "./use-phone-desk-words";
import { PhonePushAccessContext } from "./ward-phone-push";

export function WardPhoneAlertsPrompt() {
  const access = useContext(PhonePushAccessContext);
  const { state, turnOn } = usePhoneAlertsSwitch();
  const { here, buzzesFor } = usePhoneDeskWords(state);
  // Card 26 (R2-24-4): one phone buzzes for one desk, so the question says which.
  const body = buzzesFor
    ? `This phone buzzes for ${buzzesFor} now. Turning it on here changes it to ${here}.`
    : `This phone will buzz for ${here} only.`;
  const bodyRef = useRef(body);
  const toast = useOptionalToast();
  // The toast's own handlers and the sign-in already asked, held in refs so a poll never re-asks.
  const asked = useRef(false);
  const toastId = useRef<string | null>(null);
  const turnOnRef = useRef(turnOn);
  useEffect(() => {
    turnOnRef.current = turnOn;
    bodyRef.current = body;
  });

  const signedIn = access.kind === "connected";
  useEffect(() => {
    // A new sign-in is a new question; signing out (or the idle lock) closes the old one.
    if (!signedIn) {
      asked.current = false;
      if (toastId.current) toast?.dismiss(toastId.current);
      toastId.current = null;
    }
  }, [signedIn, toast]);

  const ask = signedIn && (state === "off" || state === "install");
  useEffect(() => {
    if (!ask || asked.current || !toast) return;
    asked.current = true;
    const close = () => {
      if (toastId.current) toast.dismiss(toastId.current);
      toastId.current = null;
    };
    toastId.current =
      state === "install"
        ? toast.push({
            tone: "info",
            title: "Phone alerts",
            body: PHONE_ALERTS_INSTALL_HINT,
            wrap: true,
            testId: "phone-alerts-prompt",
            nextStep: { label: "Not now", onNextStep: close },
          })
        : toast.push({
            tone: "info",
            title: "Turn phone alerts on for this desk?",
            body: bodyRef.current,
            testId: "phone-alerts-prompt",
            wrap: true,
            action: { label: "Turn on", onAction: () => turnOnRef.current() },
            nextStep: { label: "Not now", onNextStep: close },
          });
  }, [ask, state, toast]);

  return null;
}
