import { copyTextToClipboard } from "@/components/ward-management/ward-clipboard";

/** v10 phone: the list holds the steps; the sheet holds one step, the letter or the check before Send. */
export function phoneLayoutMode(view: string, sent: boolean, sheetOpen: boolean): "list" | "sheet" | "sent" | "inbox" {
  if (view === "inbox") return "inbox";
  if (sent) return "sent";
  return sheetOpen ? "sheet" : "list";
}

/** The one line under the phone list: the first three rows the letter still needs. */
export function phoneNeedsLine(labels: readonly string[]): string {
  if (!labels.length) return "Every row the letter needs is ready";
  const more = labels.length > 3 ? ` and ${labels.length - 3} more` : "";
  return `Needs ${labels.slice(0, 3).join(", ")}${more}`;
}

/** Copies the letter or handover text and says how it went. */
export async function copyReferralText(text: string, done: string, say: (notice: string) => void): Promise<void> {
  try {
    await copyTextToClipboard(text);
    say(done);
  } catch {
    say("Copy unavailable in this browser");
  }
}
