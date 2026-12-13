import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart",
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { WardGlobalSearch, clearGlobalSearchRecents } from "@/components/ward-management/ward-global-search";
import { WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

function ProvidedSearch({ onNavigate }: { onNavigate: (href: string) => void }) {
  const flow = useWardFlow();
  return (
    <WardGlobalSearch
      movements={flow.movements}
      patients={flow.patients}
      referrals={flow.referrals}
      units={flow.units}
      plannedAdmissions={flow.plannedAdmissions}
      now={flow.now}
      onNavigate={onNavigate}
    />
  );
}

function type(query: string) {
  clearGlobalSearchRecents();
  const onNavigate = vi.fn();
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <ProvidedSearch onNavigate={onNavigate} />
    </WardFlowProvider>,
  );
  const input = screen.getByTestId("ward-global-search-input");
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: query } });
  return { input, onNavigate };
}

/** FLOW-9 (D-436): Enter opens a first result that is a page, ward or place, never a person. */
describe("FLOW-9: global search Enter and the wrong-patient guard", () => {
  it("leaves nothing active and opens no patient when the first result is a person", () => {
    const { input, onNavigate } = type("ridge");
    expect(screen.getAllByTestId(/^ward-global-search-result-person-/).length).toBeGreaterThan(0);
    expect(input).not.toHaveAttribute("aria-activedescendant");
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it("opens the first result on Enter when it is a place", () => {
    const { input, onNavigate } = type("bunbury");
    expect(input).toHaveAttribute("aria-activedescendant");
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onNavigate).toHaveBeenCalledTimes(1);
    expect(onNavigate.mock.calls[0]![0]).not.toMatch(/\/people\//);
  });

  it("opens a lone ward result on Enter, with no Go to row involved", () => {
    const { input, onNavigate } = type("ready beds");
    expect(screen.getByTestId("ward-global-search-group-wards")).toBeInTheDocument();
    expect(screen.queryByTestId("ward-global-search-group-goto")).not.toBeInTheDocument();
    expect(input).toHaveAttribute("aria-activedescendant");
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onNavigate).toHaveBeenCalledTimes(1);
  });

  it("opens a first result that is a page on Enter, with no Go to row involved", () => {
    const { input, onNavigate } = type("beds");
    expect(screen.getByTestId("ward-global-search-group-views")).toBeInTheDocument();
    expect(screen.queryByTestId("ward-global-search-group-goto")).not.toBeInTheDocument();
    expect(input).toHaveAttribute("aria-activedescendant");
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onNavigate).toHaveBeenCalledTimes(1);
  });
});
