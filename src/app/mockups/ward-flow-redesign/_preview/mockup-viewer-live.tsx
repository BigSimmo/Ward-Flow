import { notFound } from "next/navigation";

/**
 * A live shared build uses this in place of `mockup-viewer.tsx` (next.config.ts, D-440 SEC-1): the
 * viewer's build and review notes name sample people, and a real-data build carries none. The
 * mock-ups are not served in production anyway.
 */
export function MockupViewer(props: { mode?: "next" | "static"; built: readonly string[] }): never {
  void props;
  notFound();
}
