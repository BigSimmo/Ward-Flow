"use client";

import { defaultWardConfiguration, type WardConfiguration } from "@/components/ward-management/ward-configuration";

import { usePageFiguresConfiguration, usePageSettingsConfiguration } from "./page-settings-configuration";
import { ruleChanges } from "../settings/settings-rule-catalogue";

/**
 * Audit M123 (Josh, 10 Nov 2026): a shared view (TV, print, weekly report) says when any of the
 * twelve shared rules is away from its default, so a room reading the figures knows the targets
 * behind them were changed here. One line, rule names and words from the Settings catalogue.
 * Null when every rule is at its default.
 */
export function localSettingsInUse(configuration: WardConfiguration): string | null {
  const changes = ruleChanges(defaultWardConfiguration(), configuration);
  if (changes.length === 0) return null;
  return `Local settings in use: ${changes
    .map((change) => `${change.entry.label} ${change.entry.display(change.after)}`)
    .join(", ")}`;
}

export { usePageSettingsConfiguration };

/**
 * The line for the given configuration, else the page's, the live board's or (signed-in executives,
 * who have no operational provider) the executive report's. Styled by the caller's own As-at class.
 */
export function LocalSettingsNote({
  className,
  testId = "ward-local-settings",
  as: Tag = "p",
  configuration,
}: {
  className?: string;
  testId?: string;
  as?: "p" | "span";
  configuration?: WardConfiguration | null;
}) {
  const pageSettings = usePageFiguresConfiguration();
  const source = configuration ?? pageSettings;
  const line = source === null ? null : localSettingsInUse(source);
  if (line === null) return null;
  return (
    <Tag className={className} data-testid={testId}>
      {line}
    </Tag>
  );
}
