"use client";

import dynamic from "next/dynamic";

import { withLoadRetry } from "@/components/ward-management/load-retry";
import { loadTogether } from "../preload-when-idle";

// Loaded after the row: the facts read the seeded referral letters, which the ward page's phone size
// limit has no room for in its first load (clinical sitting 26 Dec 2026, Q4).
const loadArrivalRecord = () => import("./ward-arrival-record");
loadTogether(loadArrivalRecord);
export const WardArrivalRecordLazy = dynamic(withLoadRetry(() => loadArrivalRecord().then((m) => m.WardArrivalRecord)));
