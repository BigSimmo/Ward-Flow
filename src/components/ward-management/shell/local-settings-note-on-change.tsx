"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";

import { withLoadRetry } from "@/components/ward-management/load-retry";
import { defaultWardConfiguration, type WardConfiguration } from "@/components/ward-management/ward-configuration";

import { usePageFiguresConfiguration } from "./page-settings-configuration";

const LoadedNote = dynamic(
  withLoadRetry(() => import("./local-settings-note").then((module) => module.LocalSettingsNote)),
);

/**
 * `LocalSettingsNote` for the shell and the TV, which every phone downloads. Its words come with the
 * whole Settings catalogue, so they load only once a shared rule is away from its default (M123), as
 * the page opens or the rule changes, and never on the usual page.
 */
export function LocalSettingsNote(props: Omit<ComponentProps<typeof LoadedNote>, "configuration">) {
  const source = usePageFiguresConfiguration();
  if (source === null) return null;
  const usual = defaultWardConfiguration();
  const changed = (Object.keys(usual) as (keyof WardConfiguration)[]).some((key) => source[key] !== usual[key]);
  return changed ? <LoadedNote {...props} /> : null;
}
