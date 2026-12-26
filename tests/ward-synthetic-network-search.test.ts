import { afterEach, expect, it } from "vitest";
import { activateScenarioNetwork, scenarioNetwork } from "@/components/ward-management/ward-scenarios";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import {
  movementOriginService,
  referralOriginService,
} from "@/components/ward-management/search/search-operational-state";
import { wardSites } from "@/components/ward-management/ward-sites";

afterEach(() => activateScenarioNetwork("standard"));

it("refreshes the origin service on search rows when switching both ways", () => {
  for (const scenario of ["standard", "wa-synthetic", "standard"] as const) {
    activateScenarioNetwork(scenario);
    const state = seedWardFlowState(scenario);
    const sites = scenarioNetwork(scenario)?.sites ?? wardSites;
    const movement = state.movements.find((entry) => entry.originEdId)!;
    const origin = sites.find((site) => site.emergencyDepartment?.id === movement.originEdId)!;
    const service = origin.service;
    expect(movementOriginService(movement)).toBe(service);
    expect(referralOriginService(origin.code)).toBe(service);
  }
});
