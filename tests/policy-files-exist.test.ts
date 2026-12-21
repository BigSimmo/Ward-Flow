import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Policy files exist (D-121 item 5, 10 Nov 2026).
 *
 * AGENTS.md and the topic files in docs/agents/ send every agent to other governing pages: "read
 * the named file before that action". If one of those pages is moved or deleted, the rule quietly
 * stops applying. This check reads every Markdown link and every backtick-quoted `.md` path in
 * those files and fails when the file it names is missing. Anchors are ignored here; the docs
 * link checker owns them.
 */
const root = join(__dirname, "..");

function policyFiles(): string[] {
  const agents = join(root, "docs", "agents");
  return [
    join(root, "AGENTS.md"),
    ...readdirSync(agents)
      .filter((name) => name.endsWith(".md"))
      .map((name) => join(agents, name)),
  ];
}

/** Repository paths a policy file names: Markdown link targets (relative to the file) and backtick paths. */
function namedPaths(file: string, text: string): string[] {
  const out = new Set<string>();
  let prose = text.replace(/```[\s\S]*?```/gu, "");
  if (file === join(root, "AGENTS.md")) {
    // The generated pointer names AGENT-CONTRACT.md in ai-rules, outside this checkout.
    prose = prose.replace(
      /<!-- BEGIN:shared-cloud-working-rules -->[\s\S]*?<!-- END:shared-cloud-working-rules -->/u,
      (pointer) => pointer.replace("`AGENT-CONTRACT.md`", "AGENT-CONTRACT.md"),
    );
  }
  for (const match of prose.matchAll(/\]\(([^)\s]+)\)/gu)) {
    const target = match[1].split("#")[0];
    if (!target || /^[a-z][a-z0-9+.-]*:/iu.test(target)) continue;
    out.add(
      relative(root, resolve(dirname(file), decodeURI(target)))
        .split("\\")
        .join("/"),
    );
  }
  for (const match of prose.matchAll(/`((?:docs|scripts|tests|\.github)\/[^`\s*<>]+\.md)(?:#[^`]*)?`/gu))
    out.add(match[1]);
  // Root-level policy files named bare, such as `CLAUDE.md` and `GEMINI.md` in AGENTS.md. Upper-case
  // names only: a lower-case bare name such as `global-rules.md` lives in another repository.
  for (const match of prose.matchAll(/`([A-Z][A-Z0-9_-]*\.md)(?:#[^`]*)?`/gu)) out.add(match[1]);
  return [...out];
}

describe("policy files exist (D-121 item 5)", () => {
  it("reads link targets and quoted paths, without anchors or web links", () => {
    const file = join(root, "docs", "agents", "example.md");
    expect(
      namedPaths(file, "[a](../ward-flow/HOW-WE-WORK.md#2-x) [b](https://example.com) `docs/DOCS-SYSTEM.md#where`"),
    ).toEqual(["docs/ward-flow/HOW-WE-WORK.md", "docs/DOCS-SYSTEM.md"]);
  });

  it("reads bare root-level policy files and leaves lower-case external names alone", () => {
    const file = join(root, "AGENTS.md");
    expect(namedPaths(file, "`CLAUDE.md`, `GEMINI.md#top` and Josh's `global-rules.md`")).toEqual([
      "CLAUDE.md",
      "GEMINI.md",
    ]);
  });

  it("treats the agent contract as external only in the generated shared rules pointer", () => {
    const file = join(root, "AGENTS.md");
    const pointer = [
      "<!-- BEGIN:shared-cloud-working-rules -->",
      "The `ai-rules` repository contains `AGENT-CONTRACT.md`. Read `docs/agents/shared-context-and-memory.md`.",
      "<!-- END:shared-cloud-working-rules -->",
    ].join("\n");
    expect(namedPaths(file, pointer)).toEqual(["docs/agents/shared-context-and-memory.md"]);
    expect(namedPaths(file, `${pointer}\nRead \`AGENT-CONTRACT.md\`.`)).toEqual([
      "docs/agents/shared-context-and-memory.md",
      "AGENT-CONTRACT.md",
    ]);
  });

  it("names only files that exist, from AGENTS.md and docs/agents", () => {
    const files = policyFiles();
    expect(files.length).toBeGreaterThan(5);
    const named = files.map((file) => ({ file, paths: namedPaths(file, readFileSync(file, "utf8")) }));
    expect(named.flatMap(({ paths }) => paths).length, "the scan found too few paths to trust").toBeGreaterThan(30);
    const missing = named.flatMap(({ file, paths }) =>
      paths
        .filter((path) => !existsSync(join(root, path)))
        .map((path) => `${relative(root, file).split("\\").join("/")} names ${path}`),
    );
    expect(missing).toEqual([]);
  });
});
