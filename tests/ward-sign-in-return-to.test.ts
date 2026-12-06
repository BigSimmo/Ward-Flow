import { isValidElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import WardFlowSignInPage from "../src/app/bedchart-sign-in/page";

vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined }),
}));
vi.mock("next/font/local", () => ({ default: () => ({ className: "font", variable: "font", style: {} }) }));

afterEach(() => {
  vi.unstubAllEnvs();
});

// D3: a signed-out visitor to a deep link returns to that page after sign-in. Only a same-origin
// relative /bedchart path counts; anything else falls back to the home page (no open redirect).
async function nextFor(next: string | string[] | undefined): Promise<string> {
  const page = await WardFlowSignInPage({ searchParams: Promise.resolve({ next }) });
  expect(isValidElement(page)).toBe(true);
  return (page as { props: { next: string } }).props.next;
}

describe("/bedchart-sign-in return path (D3)", () => {
  it("returns to a same-origin /bedchart deep link", async () => {
    expect(await nextFor("/bedchart/ed?tab=1")).toBe("/bedchart/ed?tab=1");
  });
  it("refuses off-site, protocol-relative, backslash and non-bedchart targets", async () => {
    for (const bad of ["https://elsewhere.test/bedchart", "//elsewhere.test", "/\\elsewhere.test", "/other", undefined])
      expect(await nextFor(bad)).toBe("/bedchart");
    expect(await nextFor(["/bedchart/ed"])).toBe("/bedchart");
  });
});
