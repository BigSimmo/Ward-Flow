// P2 (Josh, 26 Dec 2026): a UMRN with a symbol shows a small note and never blocks the save. Synthetic values only.
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { UmrnSymbolWarning } from "@/components/ward-management/umrn-symbol-warning";

afterEach(cleanup);

it("warns about a symbol without repeating the UMRN, and says nothing for letters and numbers", () => {
  const { rerender } = render(<UmrnSymbolWarning umrn="UM100371" />);
  expect(screen.queryByTestId("ward-umrn-symbol-warning")).toBeNull();
  rerender(<UmrnSymbolWarning umrn="UM10#371" />);
  expect(screen.getByRole("status")).toHaveTextContent(
    /^There is a symbol in this UMRN\. Check it\. You can still save\.$/u,
  );
  rerender(<UmrnSymbolWarning umrn="" />);
  expect(screen.queryByTestId("ward-umrn-symbol-warning")).toBeNull();
});
