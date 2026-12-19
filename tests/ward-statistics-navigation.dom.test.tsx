import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { StatisticsNav } from "@/components/ward-management/statistics/statistics-nav";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

const routing = vi.hoisted(() => ({ pathname: "/bedchart/statistics", push: vi.fn() }));
vi.mock("next/navigation", () => ({ usePathname: () => routing.pathname, useRouter: () => ({ push: routing.push }) }));
vi.mock("next/link", () => ({
  default: ({ children, ...props }: { children: ReactNode; href: string }) => <a {...props}>{children}</a>,
}));

describe("one shared statistics navigation", () => {
  it.each([
    ["", "Network"],
    // D-77 (change 9): the old Overview address redirects to Network, so Network is current there too.
    ["/overview", "Network"],
    ["/services", "Services"],
    ["/service/North%20Metro", "Services"],
    ["/wards", "Wards"],
    ["/ward/scgh-adult-open", "Wards"],
    ["/eds", "EDs"],
    ["/ed/scgh", "EDs"],
    ["/teams", "Teams"],
    ["/community/bentley", "Teams"],
    ["/weekly", "Weekly"],
  ])("keeps the same destinations and exactly one current page on %s", (suffix, label) => {
    routing.pathname = `/bedchart/statistics${suffix}`;
    render(<StatisticsNav />);
    const nav = within(screen.getByRole("navigation", { name: "BedChart statistics sections" }));
    const links = nav.getAllByRole("link");
    // v6 hero track (7 Oct 2026): short labels, the four unit kinds carrying their counts.
    expect(links.map((link) => link.textContent?.replace(/\d+$/, ""))).toEqual([
      "Network",
      "Services",
      "Wards",
      "EDs",
      "Teams",
      "Weekly",
    ]);
    expect(links.filter((link) => link.getAttribute("aria-current") === "page")).toHaveLength(1);
    const current = nav.getByRole("link", { name: new RegExp(`^${label}(\\s*\\d+)?$`) });
    expect(current).toHaveAttribute("aria-current", "page");
    // Each unit kind's tab opens its index page (Statistics A, 9 Oct 2026), from a detail page too.
    if (suffix.includes("/ward")) expect(current).toHaveAttribute("href", "/bedchart/statistics?browse=wards");
  });

  it.each([
    ["", undefined, "Network"],
    ["/teams", undefined, "Teams"],
    ["/weekly", undefined, "Weekly"],
    ["/service/North%20Metro", "North Metro", "Services"],
  ])("shows the same seven phone chips on %s (phone review F-12)", (suffix, slug, label) => {
    routing.pathname = `/bedchart/statistics${suffix}`;
    render(<StatisticsNav variant="chips" activeSlug={slug} withSamples={false} />);
    const nav = within(screen.getByRole("navigation", { name: "BedChart statistics sections" }));
    const links = nav.getAllByRole("link");
    expect(links.map((link) => link.textContent?.replace(/\d+$/, ""))).toEqual([
      "Network",
      "Services",
      "Wards",
      "EDs",
      "Teams",
      "Weekly",
    ]);
    const current = links.filter((link) => link.getAttribute("aria-current") === "page");
    expect(current).toHaveLength(1);
    expect(current[0]!.textContent).toMatch(new RegExp(`^${label}`));
    // One unit's page: its kind's chip is the way back to that kind's index, not an extra chip.
    expect(nav.queryAllByTestId("ward-statistics-nav-back")).toHaveLength(slug ? 1 : 0);
  });

  it("uses the same destinations from the compact mobile section menu (the kit menu, no native select)", () => {
    routing.pathname = "/bedchart/statistics";
    render(<StatisticsNav />);
    expect(document.querySelector("select")).toBeNull();
    const choose = (name: string) => {
      fireEvent.click(screen.getByRole("button", { name: "Statistics section, Network" }));
      fireEvent.click(screen.getByRole("menuitemradio", { name }));
    };
    expect(screen.getByRole("button", { name: "Statistics section, Network" })).toHaveAttribute(
      "aria-haspopup",
      "menu",
    );
    // G-01 (5 Dec 2026, D-375): Compare is gone from the sections; its table is Browse, Wards.
    expect(screen.queryByRole("menuitemradio", { name: "Compare" })).toBeNull();
    choose("Wards");
    expect(routing.push).toHaveBeenCalledWith("/bedchart/statistics?browse=wards");
    choose("Services");
    expect(routing.push).toHaveBeenCalledWith("/bedchart/statistics?browse=services");
  });
});

describe("item 104: one selector row before the data on Statistics (Josh, 19 Dec 2026)", () => {
  it("puts the scope picker and Share in the folder tab row, not on a row of their own under it", () => {
    routing.pathname = "/bedchart/statistics";
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <StatisticsNav variant="folder" testId="statistics-folder-tabs" />
      </WardFlowProvider>,
    );
    const tabs = screen.getByTestId("statistics-folder-tabs");
    expect(within(tabs).getByTestId("ward-statistics-scope-row")).toBeInTheDocument();
  });
});
