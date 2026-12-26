"use client";

import dynamic from "next/dynamic";
import { withLoadRetry } from "@/components/ward-management/load-retry";

/** "Your catchment, in hospital" (REG-174), loaded after the page like the heads-up card beside it. */
export const CatchmentInHospital = dynamic(
  withLoadRetry(() => import("./catchment-in-hospital-card").then((m) => m.CatchmentInHospitalCard)),
  { loading: () => null },
);
