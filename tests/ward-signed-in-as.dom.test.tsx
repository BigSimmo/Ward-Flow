import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { WardAskForAccess, WardRolePicker } from "@/components/ward-management/ward-shared-role-gate";
import { RailAccountMenu } from "@/components/ward-management/shell-next/next-account-menu";
import { SharedSessionContext } from "@/components/ward-management/shell/ward-shared-session-context";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {} }), usePathname: () => "/bedchart" }));

// #791: a person with more than one account can see which one this tab is signed in to.
const email = "synthetic.nurse@example.test";

it("names the signed-in account in the rail's account menu", () => {
  render(
    <SharedSessionContext.Provider value={{ signOut: () => {}, logRecordView: () => {}, accountEmail: email }}>
      <RailAccountMenu
        persona={{ name: "Synthetic person", initials: "SP", role: "Desk" }}
        variant="rail"
        onTryAnotherDesk={() => {}}
      />
    </SharedSessionContext.Provider>,
  );
  fireEvent.click(screen.getByRole("button", { name: /Account menu$/u }));
  expect(screen.getByText(email)).toBeInTheDocument();
  expect(screen.getByRole("menuitem", { name: "Sign out" })).toBeInTheDocument();
});

it("names the account on the no-role and role picker screens, and says nothing without one", () => {
  const { unmount } = render(
    <WardAskForAccess canRequest={false} api={null} accountEmail={email} onRetry={vi.fn()} onSignOut={vi.fn()} />,
  );
  expect(screen.getByTestId("ward-signed-in-as")).toHaveTextContent(`Signed in as ${email}.`);
  unmount();
  const picker = render(<WardRolePicker choices={[]} accountEmail={email} onChoose={vi.fn()} onSignOut={vi.fn()} />);
  expect(screen.getByTestId("ward-signed-in-as")).toHaveTextContent(`Signed in as ${email}.`);
  picker.unmount();
  render(<WardRolePicker choices={[]} onChoose={vi.fn()} onSignOut={vi.fn()} />);
  expect(screen.queryByTestId("ward-signed-in-as")).toBeNull();
});
