import type { ReactNode } from "react";
import { StatisticsShareProvider } from "@/components/ward-management/statistics/statistics-share";
import polish from "@/components/ward-management/statistics/statistics-polish.module.css";

/**
 * Each statistics page carries the section track and the Samples switch in its own hero band.
 */
export default function WardStatisticsLayout({ children }: { children: ReactNode }) {
  return (
    <StatisticsShareProvider>
      <div className={polish.root}>{children}</div>
    </StatisticsShareProvider>
  );
}
