import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { SettingsCommunityHours } from "@/components/ward-management/settings/settings-community-hours";
import { defaultWardConfiguration } from "@/components/ward-management/ward-configuration";
import { communityTeamOptions } from "@/components/ward-management/referrals/referral-destination-options";
import { WEEK_DAYS } from "@/components/ward-management/community-team-hours";

describe("Community team hours in Settings (clinical sitting 26 Dec 2026, Q26)", () => {
  it("fills nothing in, asks for every day and the holidays, then saves one team's hours", () => {
    const raise = vi.fn(() => ({ commandId: "a", status: "accepted" as const }));
    const team = communityTeamOptions()[0]!;
    const { rerender } = render(
      <SettingsCommunityHours configuration={defaultWardConfiguration()} raise={raise as never} />,
    );
    expect(screen.getByText(/No team has hours entered/)).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("ward-settings-community-hours-team"));
    fireEvent.click(screen.getByRole("option", { name: team }));
    expect(screen.queryAllByRole("radio", { checked: true })).toEqual([]);
    fireEvent.click(screen.getByTestId("ward-settings-community-hours-save"));
    expect(raise).not.toHaveBeenCalled();
    expect(screen.getAllByText("Choose open or closed")).toHaveLength(7);
    for (const day of WEEK_DAYS) {
      const group = screen.getByRole("radiogroup", { name: `${day} open or closed` });
      fireEvent.click(within(group).getByRole("radio", { name: day === "Monday" ? "Open" : "Closed" }));
    }
    fireEvent.change(screen.getByLabelText("Monday opens"), { target: { value: "8 am" } });
    fireEvent.change(screen.getByLabelText("Monday closes"), { target: { value: "4:30 pm" } });
    fireEvent.click(
      within(screen.getByRole("radiogroup", { name: "WA public holidays" })).getByRole("radio", { name: "Closed" }),
    );
    fireEvent.click(screen.getByTestId("ward-settings-community-hours-save"));
    expect(raise).toHaveBeenCalledTimes(1);
    const [type, event] = raise.mock.calls[0] as unknown as [
      string,
      { payload: ReturnType<typeof defaultWardConfiguration> },
    ];
    expect(type).toBe("SET_CONFIGURATION");
    expect(event.payload.communityTeamHours).toEqual({
      [team]: {
        week: [{ open: 480, close: 990 }, null, null, null, null, null, null],
        closedPublicHolidays: true,
        closedDates: [],
      },
    });
    expect(screen.getByRole("status")).toHaveTextContent(`Hours saved for ${team}.`);
    const other = communityTeamOptions()[1]!;
    const original = event.payload.communityTeamHours![team]!;
    const concurrent = { ...original, closedPublicHolidays: false };
    rerender(
      <SettingsCommunityHours
        configuration={{
          ...defaultWardConfiguration(),
          communityTeamHours: { [team]: concurrent, [other]: concurrent },
        }}
        raise={raise as never}
      />,
    );
    fireEvent.change(screen.getByLabelText("Monday closes"), { target: { value: "5 pm" } });
    fireEvent.click(screen.getByTestId("ward-settings-community-hours-save"));
    expect(raise).toHaveBeenLastCalledWith(
      "SET_CONFIGURATION",
      expect.objectContaining({
        baseConfiguration: expect.objectContaining({ communityTeamHours: { [team]: original, [other]: concurrent } }),
        payload: expect.objectContaining({ communityTeamHours: expect.objectContaining({ [other]: concurrent }) }),
      }),
    );
  });
});
