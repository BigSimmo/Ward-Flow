"use client";

// An executive statistics page whose figures could not be loaded: the page keeps its title and tabs, and
// one card says so with a Refresh button.

import { Hero, cx, folderTabClasses } from "@/components/wf";
import { WardPrototypeFooter } from "@/components/ward-management/shell/ward-prototype-footer";
import { StatisticsNav, type StatisticsNavSection } from "./statistics-nav";
import { ExecutiveStatisticsUnavailable } from "./statistics-small-numbers";
import styles from "./statistics-v6.module.css";
import unavailable from "./statistics-unavailable.module.css";

export function StatisticsUnavailablePage({ section }: { section: StatisticsNavSection }) {
  return (
    <div className={cx(styles.page, unavailable.fullHeight)} data-ward-design="v6">
      <main id="main-content" className={cx(styles.stack, unavailable.page)}>
        <Hero level={1} className={folderTabClasses.hero} title="Statistics" />
        <StatisticsNav currentSection={section} withSamples={false} variant="folder" />
        <ExecutiveStatisticsUnavailable />
        <WardPrototypeFooter testId="ward-statistics-footer" />
      </main>
    </div>
  );
}
