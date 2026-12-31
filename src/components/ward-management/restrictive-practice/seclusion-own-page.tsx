"use client";

import { useState } from "react";

import { cx, folderTabClasses, Hero, useIsPhone } from "@/components/wf";
import pageTop from "@/components/ward-management/page-top-title.module.css";

import { WardPrototypeFooter } from "../shell/ward-prototype-footer";
import type { SeclusionAsk } from "./seclusion-forms-view";
import { SeclusionFormsView } from "./seclusion-forms-view-lazy";
import styles from "./seclusion-screen.module.css";
import { SeclusionTop } from "./seclusion-top";

/**
 * SA-16 (Josh, 26 Dec 2026): a site bed manager has no Forms page (D-80), so this address keeps its
 * page and shows the same seclusion view as Forms. What the desk may record follows its own access:
 * a site bed manager reads it and marks a room, and starts or ends nothing.
 */
export function SeclusionOwnPage() {
  const isPhone = useIsPhone();
  const [ask, setAsk] = useState<(SeclusionAsk & { seen?: boolean }) | undefined>(undefined);
  return (
    <main id="main-content" className={styles.main} data-testid="seclusion-screen">
      <Hero
        level={1}
        className={cx(pageTop.hero, folderTabClasses.hero)}
        title={
          <>
            Seclusion <span className={pageTop.soft}>and restraint</span>
          </>
        }
      >
        <SeclusionTop phone={isPhone} onAsk={(kind) => setAsk((current) => ({ kind, n: (current?.n ?? 0) + 1 }))} />
      </Hero>
      <SeclusionFormsView
        ask={ask?.seen ? undefined : ask}
        onAskSeen={() => setAsk((current) => current && { ...current, seen: true })}
      />
      <WardPrototypeFooter testId="seclusion-footer" />
    </main>
  );
}
