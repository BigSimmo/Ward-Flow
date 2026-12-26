"use client";

import { Download, Printer, Share2 } from "lucide-react";
import { useState } from "react";
import { Button, Menu } from "@/components/wf";
import { DownloadRefusedError } from "./ward-download";
import { printPage } from "./use-printing";

/**
 * A list's one Share button, holding Export list and Print list. `load` imports the list's own export
 * builder on the click, so no screen carries it up front. Print is the browser's own print of the page:
 * names print in full, as on screen (D-102 keeps names out of downloaded files only). A list with only
 * one of the two shows that button itself (`ListPrintButton`): a menu of one is that item.
 */
export function ListShareMenu({
  load,
  iconOnly = false,
  disabled = false,
  testId,
}: {
  load: () => Promise<void>;
  /** The phone's form: the icon alone, with its spoken name. */
  iconOnly?: boolean;
  disabled?: boolean;
  /** The button's id; its items are `<testId>-export` and `<testId>-print`. */
  testId: string;
}) {
  const [note, setNote] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const runExport = () => {
    if (pending) return;
    setNote(null);
    setPending(true);
    load()
      .catch((error: unknown) => {
        if (error instanceof DownloadRefusedError) {
          setNote("Export is not available in this browser");
          return;
        }
        console.error("List export failed", error);
        setNote("Export failed. Try again.");
      })
      .finally(() => setPending(false));
  };
  return (
    <>
      <Menu
        label="Share"
        align="end"
        items={[
          {
            id: "export",
            label: <span data-testid={`${testId}-export`}>Export list</span>,
            icon: Download,
            disabled: disabled || pending,
            meta: disabled ? "Nothing to export" : undefined,
            onSelect: runExport,
          },
          {
            id: "print",
            label: <span data-testid={`${testId}-print`}>Print list</span>,
            icon: Printer,
            disabled,
            meta: disabled ? "Nothing to print" : undefined,
            onSelect: () => printPage(),
          },
        ]}
        trigger={(props) =>
          iconOnly ? (
            <Button
              {...props}
              variant="sec"
              iconOnly
              icon={Share2}
              aria-label="Share: export or print this list"
              data-testid={testId}
            />
          ) : (
            <Button {...props} variant="sec" icon={Share2} data-testid={testId}>
              Share
            </Button>
          )
        }
      />
      {/* Always present, so a screen reader announces the note when it arrives. Visually hidden while
          empty, so it takes no gap in a flex row. */}
      <span role="status" className={note ? undefined : "sr-only"}>
        {note}
      </span>
    </>
  );
}
