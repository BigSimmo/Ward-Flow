import { useContext, useEffect } from "react";

import { SharedSessionContext, type RecordViewSurface } from "./ward-shared-session-context";

/**
 * REG-303: a patient's record opened inside a page (one transport job, not its own address) goes in the
 * signed-in site's record access log like a page opening does. Nothing in the local demo.
 */
export function useLogRecordOpening(patientId: string | undefined, surface: RecordViewSurface): void {
  const session = useContext(SharedSessionContext);
  useEffect(() => {
    if (patientId !== undefined) void session?.logRecordView(patientId, surface);
  }, [session, patientId, surface]);
}
