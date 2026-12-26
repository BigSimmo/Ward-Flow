import { Suspense, type ReactNode } from "react";
import { StatisticsSampleFigures } from "@/components/ward-management/statistics/statistics-sample-figures-lazy";
import { StatisticsShareProvider } from "@/components/ward-management/statistics/statistics-share";
import polish from "@/components/ward-management/statistics/statistics-polish.module.css";

/**
 * Each statistics page carries the section track and the Samples switch in its own hero band.
 * Invented sample charts, when switched on, follow the page's real figures.
 */
export default function WardStatisticsLayout({ children }: { children: ReactNode }) {
  return (
    <StatisticsShareProvider>
      <div className={polish.root}>
        {children}
        {/* It reads the page's scope from the address, so it waits for the query string. */}
        <Suspense fallback={null}>
          <StatisticsSampleFigures />
        </Suspense>
      </div>
    </StatisticsShareProvider>
  );
}
