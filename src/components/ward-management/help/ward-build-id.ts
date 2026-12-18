// Item 57: the build number Help shows and "Report a problem" carries, so a report says which
// version the reporter saw. It is the release label next.config.ts bakes in (`__WARD_RELEASE__`,
// the Railway commit, the same one the error tracker uses): a plain code label, never a person.
declare const __WARD_RELEASE__: string | undefined;

/** The first 7 characters of a commit, or the whole label when it is short. "dev" when none is baked in. */
export function shortBuildId(release: string | undefined): string {
  const label = (release ?? "").trim();
  if (!/^[A-Za-z0-9_.-]+$/.test(label)) return "dev";
  return /^[0-9a-f]{40}$/i.test(label) ? label.slice(0, 7).toLowerCase() : label.slice(0, 12);
}

/** This build's short id, read where the bundler defines it; "dev" under tests and local runs. */
export function wardBuildId(): string {
  return shortBuildId(typeof __WARD_RELEASE__ === "string" ? __WARD_RELEASE__ : undefined);
}
