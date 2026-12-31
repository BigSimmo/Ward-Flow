// @ts-check
// D-690: updates ward names, bed numbers and added wards in a saved workspace from the app's own
// files, keeping every record. Reads only, unless --apply is given with every confirmation below.
// Running it against live data needs Josh's own separate yes each time (README.md).
import { pathToFileURL } from "node:url";
import { bootstrapCoordinators } from "./auth.mjs";
import { readConfig } from "./config.mjs";
import { createBackend } from "./providers.mjs";

/** Typed in full to apply, so a copied dry-run line can never change anything. */
export const APPLY_CONFIRMATION = "josh-said-yes-to-this-run";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const USAGE = `Usage: update-ward-details.mjs --workspace=<id> --actor=<coordinator account id>
  Shows what would change and saves nothing.
To save it, add: --apply --expected-revision=<revision shown> --confirm=${APPLY_CONFIRMATION}`;

/** Every option is named and checked before any connection is opened. */
export function parseWardDetailsArguments(args) {
  const given = new Map();
  for (const argument of args) {
    const [, name, value] = /^--(workspace|actor|expected-revision|confirm)=(.+)$/u.exec(argument) ?? [];
    const key = argument === "--apply" ? "apply" : name;
    if (!key || given.has(key)) throw new Error(USAGE);
    given.set(key, value ?? true);
  }
  const workspaceId = String(given.get("workspace") ?? "").toLowerCase();
  const actorId = String(given.get("actor") ?? "").toLowerCase();
  if (!UUID.test(workspaceId) || !UUID.test(actorId)) throw new Error(USAGE);
  if (!given.has("apply")) {
    if (given.has("confirm") || given.has("expected-revision")) throw new Error(USAGE);
    return { workspaceId, actorId, apply: false, expectedRevision: null };
  }
  const revision = String(given.get("expected-revision") ?? "");
  if (!/^[1-9]\d{0,14}$/u.test(revision) || given.get("confirm") !== APPLY_CONFIRMATION) throw new Error(USAGE);
  return { workspaceId, actorId, apply: true, expectedRevision: Number(revision) };
}

/** The result in plain lines: wards and beds only, never a person. */
export function describeWardDetails({ status, body }) {
  const line = ({ unitId, field, from, to }) => `${unitId} ${field}: ${JSON.stringify(from)} to ${JSON.stringify(to)}`;
  const changing = (body.changes?.length ?? 0) + (body.added?.length ?? 0) + (body.removed?.length ?? 0) > 0;
  return [
    ...(body.error ? [body.error] : []),
    ...(body.changes ?? []).map((change) => `Change: ${line(change)}`),
    ...(body.added ?? []).map((ward) => `Add: ${ward.unitId} "${ward.name}", ${ward.beds} beds, none ready yet`),
    ...(body.removed ?? []).map((ward) => `Remove: ${ward.unitId} "${ward.name}"`),
    ...(body.refusals ?? []).map((refusal) => `Refused: ${refusal}`),
    ...(body.notUpdated ?? []).map((change) => `Differs, left alone: ${line(change)}`),
    ...(body.revision === undefined ? [] : [`Workspace revision: ${body.revision}`]),
    status !== 200 || body.refusals?.length
      ? "Nothing was saved."
      : body.applied
        ? "Saved."
        : changing
          ? "Dry run. Nothing was saved."
          : "Already up to date. Nothing was saved.",
  ];
}

/** Runs one update against an already opened backend. */
export async function runWardDetails(options, { config, sharedStore }) {
  if (!config.shared || !sharedStore) throw new Error("The shared workspace is not switched on in this configuration");
  if (config.workspaceId.toLowerCase() !== options.workspaceId)
    throw new Error("The named workspace is not the one this configuration points at");
  const bootstrap = bootstrapCoordinators(config).includes(options.actorId);
  const view = await sharedStore.viewer(options.actorId, {
    bootstrap,
    workingAs: bootstrap ? "bootstrap" : null,
    touch: false,
  });
  return sharedStore.updateWardDetails(view, options);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let options;
  try {
    options = parseWardDetailsArguments(process.argv.slice(2));
  } catch {
    console.error(USAGE);
    process.exitCode = 1;
  }
  if (options) {
    let backend;
    try {
      backend = await createBackend(readConfig());
      const result = await runWardDetails(options, backend);
      for (const line of describeWardDetails(result)) console.log(line);
      if (result.status !== 200 || result.body.refusals?.length) process.exitCode = 1;
    } catch {
      // The reason may carry connection details, so it is never printed.
      console.error("Ward details update refused or unavailable; nothing was saved. Check the private configuration");
      process.exitCode = 1;
    } finally {
      await backend?.pool?.end().catch(() => {});
    }
  }
}
