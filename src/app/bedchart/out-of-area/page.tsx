import type { Metadata } from "next";

import { OutOfAreaBoard } from "@/components/ward-management/out-of-area/out-of-area-board";
import { recordIdFromAddress } from "@/components/ward-management/shell/ward-record-address";

export const metadata: Metadata = {
  title: "Out of area — BedChart",
  description:
    "Synthetic out-of-area ledger for the BedChart prototype — who is in a bed far from home, and how long since they arrived.",
};

/** `?admissionId=` (a coded stay, never a name) opens that person's return plan, as an Alerts row does. */
export default async function WardOutOfAreaPage({
  searchParams,
}: {
  searchParams?: Promise<{ admissionId?: string | string[] }>;
}) {
  const { admissionId } = (await searchParams) ?? {};
  const openAdmissionId = typeof admissionId === "string" ? recordIdFromAddress(admissionId) : undefined;
  return <OutOfAreaBoard key={openAdmissionId} openAdmissionId={openAdmissionId} />;
}
