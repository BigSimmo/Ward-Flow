"use client";

import { PanelDrawer } from "@/components/wf";
import type { Admission } from "@/components/ward-management/ward-admissions";

import { HomeServiceReturnPanel } from "./home-service-return-panel-lazy";

/**
 * R2-3-8 (26 Dec 2026): the home service step for one person the Out of area list does not hold. The
 * list shows nobody until travel times are checked (D-193), so an alert's link opens this instead of
 * an empty page: the answer or a new review day can still be recorded.
 */
export function HomeServiceReturnDrawer({
  admission,
  name,
  ward,
  onClose,
}: {
  admission: Admission;
  name: string;
  ward: string | undefined;
  onClose: () => void;
}) {
  return (
    <PanelDrawer
      open
      onClose={onClose}
      title={name}
      subtitle={`Now in ${ward ?? "a ward not recorded"}`}
      closeLabel="Close return plan"
      bodyLabel="Return plan"
      testId="ward-home-service-return-drawer"
    >
      <HomeServiceReturnPanel key={admission.id} admissionId={admission.id} />
    </PanelDrawer>
  );
}
