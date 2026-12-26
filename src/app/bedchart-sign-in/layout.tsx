import type { ReactNode } from "react";

import { WardPwaRegistration } from "@/components/ward-management/shell/ward-pwa-registration";

/** Starts the offline worker here too, so this address shows the offline page when there is no connection. */
export default function WardFlowSignInLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <WardPwaRegistration />
      {children}
    </>
  );
}
