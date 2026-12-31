import type { ReactNode } from "react";

import { FrontDoorOffline } from "@/components/ward-management/front-door/front-door-offline";

/** Starts the front door's own offline worker, so this address shows the offline page without a connection. */
export default function SignInLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <FrontDoorOffline />
      {children}
    </>
  );
}
