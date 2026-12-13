import type { Metadata } from "next";

import { AddPatientForm } from "@/components/ward-management/patients/add-patient";

export const metadata: Metadata = {
  title: "Add patient — BedChart",
  description: "Synthetic front-door add-patient form for the BedChart prototype.",
};

type AddPatientPageProps = { searchParams?: Promise<Record<string, string | string[] | undefined>> };

/** FLOW-17: Start a triage opens this page with `?then=triage`, so adding the person opens their triage. */
export default async function AddPatientPage({ searchParams }: AddPatientPageProps) {
  const params = (await searchParams) ?? {};
  return <AddPatientForm startTriage={params.then === "triage"} />;
}
