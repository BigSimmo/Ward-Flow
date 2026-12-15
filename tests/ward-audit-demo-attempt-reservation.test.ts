import { afterEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "@/app/api/session/route";
import { resetWrongTriesForTests } from "@/lib/demo-code-tries";
import { demoCodeMatches } from "@/lib/front-door-pass";

vi.mock("@/lib/front-door-pass", async (original) => ({
  ...(await original<typeof import("@/lib/front-door-pass")>()),
  demoCodeMatches: vi.fn(),
}));

afterEach(() => {
  resetWrongTriesForTests();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

it("reserves the address budget before admitting asynchronous code comparisons", async () => {
  vi.stubEnv("WARD_FRONT_DOOR", "required");
  vi.stubEnv("WARD_PASS_SECRET", "synthetic-audit-reservation-secret-0123456789"); // gitleaks:allow
  vi.stubEnv("NEXT_PUBLIC_WARD_SHARED_ENABLED", "false");
  vi.stubEnv("WARD_TRUSTED_PROXY_ADDRESSES", "*");
  const finish: Array<() => void> = [];
  vi.mocked(demoCodeMatches).mockImplementation(
    () => new Promise<boolean>((resolve) => finish.push(() => resolve(false))),
  );
  const requests: Array<Promise<Response>> = [];
  try {
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const before = vi.mocked(demoCodeMatches).mock.calls.length;
      let settled = false;
      const pending = POST(
        new NextRequest("https://ward.example.test/api/session", {
          method: "POST",
          headers: { "content-type": "application/json", "x-real-ip": "192.0.2.80" },
          body: JSON.stringify({ demoCode: "WRONG" }),
        }),
      );
      requests.push(pending);
      void pending.then(() => {
        settled = true;
      });
      // Stage real body reads so this checks the separate wrong-code budget, not the 8-read
      // parser limit. Keep every comparison pending. The budget is reserved before the await, so
      // the last 10 tries are refused with a pause before their code is compared at all (M1).
      await vi.waitFor(
        () => {
          expect(settled || vi.mocked(demoCodeMatches).mock.calls.length > before).toBe(true);
        },
        { interval: 1, timeout: 1000 },
      );
    }
    expect(demoCodeMatches).toHaveBeenCalledTimes(10);
  } finally {
    finish.forEach((resolve) => resolve());
    await Promise.all(requests);
  }
  const statuses = (await Promise.all(requests)).map((response) => response.status);
  expect(statuses.filter((status) => status === 401)).toHaveLength(10);
  expect(statuses.filter((status) => status === 429)).toHaveLength(10);
});

it("does not exhaust the wrong-code budget with successful presenter sign-ins", async () => {
  vi.stubEnv("WARD_FRONT_DOOR", "required");
  vi.stubEnv("WARD_PASS_SECRET", "synthetic-audit-reservation-secret-0123456789"); // gitleaks:allow
  vi.stubEnv("NEXT_PUBLIC_WARD_SHARED_ENABLED", "false");
  vi.stubEnv("WARD_TRUSTED_PROXY_ADDRESSES", "*");
  vi.mocked(demoCodeMatches).mockResolvedValue(true);
  for (let i = 0; i < 20; i++) {
    const response = await POST(
      new NextRequest("https://ward.example.test/api/session", {
        method: "POST",
        headers: { "content-type": "application/json", "x-real-ip": "192.0.2.81" },
        body: JSON.stringify({ demoCode: "VALID-SYNTHETIC" }),
      }),
    );
    expect(response.status).toBe(204);
  }
});

it("M1: past the limit the right code gets the same pause as a wrong one, and is never compared", async () => {
  vi.stubEnv("WARD_FRONT_DOOR", "required");
  vi.stubEnv("WARD_PASS_SECRET", "synthetic-audit-reservation-secret-0123456789"); // gitleaks:allow
  vi.stubEnv("NEXT_PUBLIC_WARD_SHARED_ENABLED", "false");
  vi.stubEnv("WARD_TRUSTED_PROXY_ADDRESSES", "*");
  const send = (demoCode: string) =>
    POST(
      new NextRequest("https://ward.example.test/api/session", {
        method: "POST",
        headers: { "content-type": "application/json", "x-real-ip": "192.0.2.82" },
        body: JSON.stringify({ demoCode }),
      }),
    );
  const describe = async (response: Response) => ({
    status: response.status,
    headers: [...response.headers.entries()],
    body: await response.text(),
  });
  vi.mocked(demoCodeMatches).mockImplementation(async (code: string) => code === "RIGHT-SYNTHETIC");
  for (let i = 0; i < 10; i++) expect((await send("WRONG")).status).toBe(401);
  expect(demoCodeMatches).toHaveBeenCalledTimes(10);
  // Past the limit the answer is the same pause for a right and a wrong code, so it says nothing
  // about the code, and neither guess is compared or counted.
  const wrong = await describe(await send("WRONG"));
  const right = await describe(await send("RIGHT-SYNTHETIC"));
  expect(wrong.status).toBe(429);
  expect(right).toEqual(wrong);
  expect(demoCodeMatches).toHaveBeenCalledTimes(10);
  for (let i = 0; i < 50; i++) expect(await describe(await send(i % 2 ? "RIGHT-SYNTHETIC" : "WRONG"))).toEqual(wrong);
  expect(demoCodeMatches).toHaveBeenCalledTimes(10);
});
