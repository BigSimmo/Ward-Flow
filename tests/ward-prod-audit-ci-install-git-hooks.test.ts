import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const created: string[] = [];
afterEach(() => {
  for (const root of created.splice(0)) rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

const chainingHook = `#!/bin/sh
top=$(git rev-parse --show-toplevel)
hook="$top/.githooks/$(basename "$0")"
if [ -x "$hook" ]; then
  exec "$hook" "$@"
fi
`;

function writeChainingHooks(dir: string) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "pre-commit"), chainingHook, { mode: 0o755 });
  writeFileSync(join(dir, "pre-push"), chainingHook, { mode: 0o755 });
}

function fixture(
  globalHooksPathOrOptions?:
    | string
    | {
        globalHooksPath?: string;
        localHooksPath?: string;
        chainGlobal?: boolean;
        chainLocal?: boolean;
        env?: Record<string, string | undefined>;
        repoHooksMode?: number;
      },
) {
  const options =
    typeof globalHooksPathOrOptions === "string"
      ? { globalHooksPath: globalHooksPathOrOptions }
      : { ...globalHooksPathOrOptions };
  const root = mkdtempSync(join(tmpdir(), "ward-install-hooks-"));
  created.push(root);
  const home = join(root, "home");
  const repo = join(root, "repo");
  mkdirSync(home);
  mkdirSync(join(repo, "scripts"), { recursive: true });
  cpSync("scripts/install-git-hooks.mjs", join(repo, "scripts/install-git-hooks.mjs"));
  if (options.repoHooksMode !== undefined) {
    mkdirSync(join(repo, ".githooks"));
    writeFileSync(join(repo, ".githooks", "pre-commit"), "#!/bin/sh\nexit 0\n", {
      mode: options.repoHooksMode,
    });
    writeFileSync(join(repo, ".githooks", "pre-push"), "#!/bin/sh\nexit 0\n", {
      mode: options.repoHooksMode,
    });
  }
  let globalHooksPath = options.globalHooksPath;
  if (options.chainGlobal) {
    globalHooksPath = join(root, "machine-hooks");
    writeChainingHooks(globalHooksPath);
  }
  if (globalHooksPath) writeFileSync(join(home, ".gitconfig"), `[core]\n\thooksPath = ${globalHooksPath}\n`);
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    HOME: home,
    XDG_CONFIG_HOME: join(home, ".config"),
    GIT_CONFIG_NOSYSTEM: "1",
    ...(options.env ?? {}),
  };
  delete env.GIT_CONFIG_GLOBAL;
  if (!options.env || options.env.WARDFLOW_KEEP_HOOKSPATH === undefined) {
    delete env.WARDFLOW_KEEP_HOOKSPATH;
  }
  execFileSync("git", ["init", "--quiet"], { cwd: repo, env });
  if (options.chainLocal) {
    const localDir = join(root, "local-hooks");
    writeChainingHooks(localDir);
    execFileSync("git", ["config", "--local", "core.hooksPath", localDir], { cwd: repo, env });
  } else if (options.localHooksPath) {
    execFileSync("git", ["config", "--local", "core.hooksPath", options.localHooksPath], { cwd: repo, env });
  }
  const run = () =>
    spawnSync(process.execPath, ["scripts/install-git-hooks.mjs"], {
      cwd: repo,
      env,
      encoding: "utf8",
      timeout: 10_000,
    });
  const config = (...args: string[]) =>
    spawnSync("git", ["config", ...args, "--get", "core.hooksPath"], {
      cwd: repo,
      env,
      encoding: "utf8",
    }).stdout.trim();
  return { run, config, repo, globalHooksPath, root };
}

describe("install-git-hooks and a machine-wide hooks folder", () => {
  it("sets the repository-local hooks path and warns, naming the global one it leaves in place", () => {
    const { run, config } = fixture("/opt/invented-scanner-hooks");
    const result = run();
    expect(result.status).toBe(0);
    expect(config("--local")).toBe(".githooks");
    expect(config("--global")).toBe("/opt/invented-scanner-hooks");
    expect(result.stderr).toContain("global core.hooksPath (/opt/invented-scanner-hooks)");
  });

  it("stays quiet when there is no global hooks path", () => {
    const { run, config } = fixture();
    const result = run();
    expect(result.status).toBe(0);
    expect(config("--local")).toBe(".githooks");
    expect(result.stderr).not.toContain("warning");
  });

  it("leaves a chaining global hooks path alone and prints a notice", () => {
    const { run, config, globalHooksPath } = fixture({ chainGlobal: true });
    const result = run();
    expect(result.status).toBe(0);
    expect(config("--local")).toBe("");
    expect(config("--global")).toBe(globalHooksPath);
    expect(result.stdout).toContain(
      `leaving global core.hooksPath (${globalHooksPath}) in place because it already runs .githooks`,
    );
    expect(result.stderr).not.toContain("does not run in this");
  });

  it("leaves a chaining local hooks path alone and prints a notice", () => {
    const { run, config, root } = fixture({ chainLocal: true });
    const localDir = join(root, "local-hooks");
    const result = run();
    expect(result.status).toBe(0);
    expect(config("--local")).toBe(localDir);
    expect(result.stdout).toContain(
      `leaving local core.hooksPath (${localDir}) in place because it already runs .githooks`,
    );
  });

  it("still installs .githooks when hooks only mention .githooks in a comment", () => {
    const root = mkdtempSync(join(tmpdir(), "ward-install-hooks-"));
    created.push(root);
    const hooksDir = join(root, "comment-hooks");
    mkdirSync(hooksDir);
    const commentOnly = `#!/bin/sh
# TODO: invoke .githooks/pre-commit and .githooks/pre-push
exit 0
`;
    writeFileSync(join(hooksDir, "pre-commit"), commentOnly, { mode: 0o755 });
    writeFileSync(join(hooksDir, "pre-push"), commentOnly, { mode: 0o755 });
    const { run, config } = fixture({ globalHooksPath: hooksDir });
    const result = run();
    expect(result.status).toBe(0);
    expect(config("--local")).toBe(".githooks");
    expect(result.stderr).toContain(`global core.hooksPath (${hooksDir})`);
  });

  it("still installs .githooks when a global hooks path does not chain both required hooks", () => {
    const root = mkdtempSync(join(tmpdir(), "ward-install-hooks-"));
    created.push(root);
    const hooksDir = join(root, "partial-hooks");
    mkdirSync(hooksDir);
    writeFileSync(join(hooksDir, "pre-commit"), chainingHook, { mode: 0o755 });
    const { run, config } = fixture({ globalHooksPath: hooksDir });
    const result = run();
    expect(result.status).toBe(0);
    expect(config("--local")).toBe(".githooks");
    expect(result.stderr).toContain(`global core.hooksPath (${hooksDir})`);
  });

  it("leaves a non-chaining hooks path alone when WARDFLOW_KEEP_HOOKSPATH=1 and warns about scans", () => {
    const { run, config } = fixture({
      globalHooksPath: "/opt/invented-scanner-hooks",
      env: { WARDFLOW_KEEP_HOOKSPATH: "1" },
    });
    const result = run();
    expect(result.status).toBe(0);
    expect(config("--local")).toBe("");
    expect(config("--global")).toBe("/opt/invented-scanner-hooks");
    expect(result.stdout).toContain(
      "leaving global core.hooksPath (/opt/invented-scanner-hooks) in place because WARDFLOW_KEEP_HOOKSPATH=1",
    );
    expect(result.stderr).toContain("does not obviously run .githooks");
  });

  it("still makes committed hooks executable when a chaining hooks path is left in place", () => {
    const { run, repo } = fixture({ chainGlobal: true, repoHooksMode: 0o644 });
    const result = run();
    expect(result.status).toBe(0);
    expect((statSync(join(repo, ".githooks", "pre-commit")).mode & 0o111) !== 0).toBe(true);
    expect((statSync(join(repo, ".githooks", "pre-push")).mode & 0o111) !== 0).toBe(true);
  });
});
