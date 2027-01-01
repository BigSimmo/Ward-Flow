import { CLINICAL_VALUES } from "../ward-clinical-values";
import type { ReleasedCount } from "./executive-statistics-contract";
import { smallNumberParts, SMALL_NUMBER_NOT_SHOWN } from "../ward-access-scope-records";

/** Private release keys name measures, never subjects. They are not part of the wire contract. */
export type ReportingCount = { readonly reportingCount: string };
type Cell = { value: number; shown: boolean; priority: number; minimum: number; maximum: number };
type Equation = Map<string, number>;
type IntegerWitness = Map<string, number>;
const EPSILON = 1e-8;

function reduce(row: Equation, basis: Map<string, Equation>): Equation {
  const result = new Map(row);
  const pending = [...result.keys()];
  for (let index = 0; index < pending.length; index++) {
    const pivot = pending[index]!;
    const known = basis.get(pivot);
    if (!known) continue;
    const factor = result.get(pivot) ?? 0;
    if (Math.abs(factor) < EPSILON) continue;
    for (const [key, value] of known) {
      const next = (result.get(key) ?? 0) - factor * value;
      if (Math.abs(next) < EPSILON) result.delete(key);
      else {
        if (!result.has(key)) pending.push(key);
        result.set(key, next);
      }
    }
  }
  return result;
}

/**
 * The reduced relationships the witness search walks. Each row is reduced against the rows before
 * it, so it never names an earlier pivot, and a new row only changes the directions of the counts
 * it names. Directions are therefore kept until such a row stays.
 */
class SearchBasis {
  readonly rows = new Map<string, Equation>();
  private readonly order = new Map<string, number>();
  private readonly dependents = new Map<string, Set<string>>();
  private readonly directions = new Map<string, ReadonlyMap<string, number>>();
  private inserted = 0;

  insert(row: Equation): string | null {
    const reduced = reduce(row, this.rows);
    const first = reduced.entries().next().value as [string, number] | undefined;
    if (!first) return null;
    const [pivot, scale] = first;
    const scaled = new Map([...reduced].map(([key, value]) => [key, value / scale]));
    this.rows.set(pivot, scaled);
    this.order.set(pivot, this.inserted++);
    for (const key of scaled.keys())
      if (key !== pivot) {
        const dependents = this.dependents.get(key);
        if (dependents) dependents.add(pivot);
        else this.dependents.set(key, new Set([pivot]));
      }
    for (const key of scaled.keys()) this.directions.delete(key);
    return pivot;
  }

  /** Takes back the newest row, which is always the last one inserted. */
  remove(pivot: string): void {
    const row = this.rows.get(pivot)!;
    for (const key of row.keys()) {
      this.dependents.get(key)?.delete(pivot);
      this.directions.delete(key);
    }
    this.rows.delete(pivot);
    this.order.delete(pivot);
  }

  /** How every dependent count moves when one free count moves by one. */
  direction(freeKey: string): ReadonlyMap<string, number> {
    const known = this.directions.get(freeKey);
    if (known) return known;
    const affected = new Set<string>();
    const pending = [freeKey];
    for (let cursor = 0; cursor < pending.length; cursor++)
      for (const pivot of this.dependents.get(pending[cursor]!) ?? [])
        if (!affected.has(pivot)) {
          affected.add(pivot);
          pending.push(pivot);
        }
    const direction = new Map<string, number>([[freeKey, 1]]);
    for (const pivot of [...affected].sort((left, right) => this.order.get(right)! - this.order.get(left)!)) {
      let value = 0;
      for (const [key, coefficient] of this.rows.get(pivot)!)
        if (key !== pivot) value -= coefficient * (direction.get(key) ?? 0);
      if (Math.abs(value) > EPSILON) direction.set(pivot, value);
    }
    this.directions.set(freeKey, direction);
    return direction;
  }
}

/**
 * One release decision for the complete supplied bundle. Relationships are explicit, checked
 * against the private measurements and never inferred from equal numeric values. Genuine
 * partitions and subset complements are equations; urgent and unplaced are separate subsets.
 *
 * Candidates retain insertion/priority order. An additional exact value is refused if it makes
 * any small cell (including an unshown complement) exactly recoverable through the registered
 * equations/tag bounds. Every accepted bundle also requires a checked integer alternative for
 * every protected cell; approximate propagation and a floating search basis never approve it.
 * This is current-bundle complementary protection, not a promise against temporal observations,
 * the approved exact-bed exception or external knowledge.
 */
export class ExecutiveCountRelease {
  private readonly cells = new Map<string, Cell>();
  private readonly equations: Equation[] = [];
  private readonly equationLinks = new Map<string, number[]>();
  private readonly partitions: { total: string; parts: string[] }[] = [];
  private readonly components = new Map<string, ReadonlySet<string>>();
  private readonly componentOrder = new Map<ReadonlySet<string>, readonly string[]>();
  private resolved: Map<string, ReleasedCount> | null = null;
  readonly threshold = CLINICAL_VALUES.smallNumberHidden.value;

  count(key: string, value: number, priority = 10): ReportingCount {
    if (this.resolved) throw new Error("Reporting release is already final.");
    if (!key || !Number.isSafeInteger(value) || value < 0) throw new Error("Invalid reporting measure.");
    const previous = this.cells.get(key);
    if (previous && previous.value !== value) throw new Error(`Conflicting reporting measure: ${key}`);
    this.cells.set(key, {
      value,
      shown: true,
      priority: Math.min(previous?.priority ?? priority, priority),
      minimum: previous?.minimum ?? 0,
      maximum: previous?.maximum ?? Number.MAX_SAFE_INTEGER,
    });
    return { reportingCount: key };
  }

  partition(total: ReportingCount, parts: readonly ReportingCount[]): void {
    if (this.resolved) throw new Error("Reporting release is already final.");
    const row: Equation = new Map([[total.reportingCount, 1]]);
    for (const part of parts) row.set(part.reportingCount, (row.get(part.reportingCount) ?? 0) - 1);
    this.addEquation(row);
    this.partitions.push({ total: total.reportingCount, parts: parts.map((part) => part.reportingCount) });
  }

  subset(total: ReportingCount, part: ReportingCount): void {
    const parent = this.cell(total.reportingCount);
    const child = this.cell(part.reportingCount);
    const value = parent.value - child.value;
    if (value < 0) throw new Error("Reporting subset exceeds its population.");
    const key = `complement:${total.reportingCount}:${part.reportingCount}`;
    if (!this.cells.has(key))
      this.cells.set(key, { value, shown: false, priority: Infinity, minimum: 0, maximum: Number.MAX_SAFE_INTEGER });
    this.partition(total, [part, { reportingCount: key }]);
  }

  sum(key: string, parts: readonly ReportingCount[], priority = 10): ReportingCount {
    const total = this.count(
      key,
      parts.reduce((value, part) => value + this.cell(part.reportingCount).value, 0),
      priority,
    );
    this.partition(total, parts);
    return total;
  }

  /** Bounds already observable from an unchanged selector's published/absent measure. */
  bounds(token: ReportingCount, minimum: number, maximum = Number.MAX_SAFE_INTEGER): void {
    if (this.resolved) throw new Error("Reporting release is already final.");
    if (!Number.isSafeInteger(minimum) || !Number.isSafeInteger(maximum) || minimum < 0 || maximum < minimum)
      throw new Error("Invalid reporting observable bounds.");
    const cell = this.cell(token.reportingCount);
    cell.minimum = Math.max(cell.minimum, minimum);
    cell.maximum = Math.min(cell.maximum, maximum);
    if (cell.value < cell.minimum || cell.value > cell.maximum)
      throw new Error("Reporting observable bounds disagree with the selector.");
  }

  private cell(key: string): Cell {
    const cell = this.cells.get(key);
    if (!cell) throw new Error("Unknown reporting measure.");
    return cell;
  }

  private addEquation(row: Equation): void {
    for (const [key, coefficient] of row) if (coefficient === 0) row.delete(key);
    const actual = [...row].reduce(
      (sum, [key, coefficient]) => sum + BigInt(this.cell(key).value) * BigInt(coefficient),
      0n,
    );
    if (actual !== 0n) throw new Error("Reporting relationship does not match its measured population.");
    if (row.size) {
      const index = this.equations.length;
      this.equations.push(row);
      for (const key of row.keys()) this.equationLinks.set(key, [...(this.equationLinks.get(key) ?? []), index]);
    }
  }

  /** The values each count could take from its tag alone, before any equation is used. */
  private tagRanges(exact: ReadonlySet<string>, withheld: ReadonlySet<string>): Map<string, [number, number]> {
    const ranges = new Map<string, [number, number]>();
    for (const [key, cell] of this.cells) {
      const small = cell.value > 0 && cell.value < this.threshold;
      // Existing smallNumberParts can promote small values to not-shown for complementary
      // protection. A withheld tag therefore honestly covers any positive count. Only a
      // retained small tag says 1..threshold-1. Unshown internal complements say nothing.
      const range: [number, number] = exact.has(key)
        ? [cell.value, cell.value]
        : cell.shown
          ? [cell.value === 0 ? 0 : 1, small && !withheld.has(key) ? this.threshold - 1 : Infinity]
          : [0, Infinity];
      ranges.set(key, [Math.max(range[0], cell.minimum), Math.min(range[1], cell.maximum)]);
    }
    return ranges;
  }

  private rangesExposeSmall(exact: ReadonlySet<string>, withheld: ReadonlySet<string>): Set<string> {
    return this.tightenRanges(
      this.tagRanges(exact, withheld),
      this.equations.map((_, index) => index),
    );
  }

  /**
   * Tightens `ranges` in place from the `pending` equations until nothing moves, or until a small
   * count has one possible value. Tightening only ever narrows a range, so settled ranges that gain
   * one exact count reach the same end from that count's equations alone as from a fresh start.
   */
  private tightenRanges(ranges: Map<string, [number, number]>, pending: number[]): Set<string> {
    // Revisit an equation only when one of its inputs tightened, rather than scanning the
    // complete bundle on every propagation pass.
    const queued = new Uint8Array(this.equations.length);
    for (const index of pending) queued[index] = 1;
    const maximumVisits = (this.cells.size * 2 + 1) * Math.max(1, this.equations.length);
    for (let cursor = 0; cursor < pending.length; cursor++) {
      if (cursor >= maximumVisits) throw new Error("Reporting release propagation exceeded its bound.");
      const index = pending[cursor]!;
      queued[index] = 0;
      const equation = this.equations[index]!;
      for (const [key, coefficient] of equation) {
        let low = 0;
        let high = 0;
        for (const [other, factor] of equation) {
          if (other === key) continue;
          const [minimum, maximum] = ranges.get(other)!;
          low += factor > 0 ? factor * minimum : factor * maximum;
          high += factor > 0 ? factor * maximum : factor * minimum;
        }
        const old = ranges.get(key)!;
        const proposedLow = coefficient > 0 ? -high / coefficient : -low / coefficient;
        const proposedHigh = coefficient > 0 ? -low / coefficient : -high / coefficient;
        const next: [number, number] = [
          Math.max(old[0], Math.ceil(proposedLow - EPSILON)),
          Math.min(old[1], Math.floor(proposedHigh + EPSILON)),
        ];
        if (next[0] !== old[0] || next[1] !== old[1]) {
          ranges.set(key, next);
          for (const affected of this.equationLinks.get(key) ?? [])
            if (!queued[affected]) {
              pending.push(affected);
              queued[affected] = 1;
            }
          const cell = this.cell(key);
          if (cell.value > 0 && cell.value < this.threshold && next[0] === next[1]) return new Set([key]);
        }
      }
    }
    return new Set();
  }

  /** What `rangesExposeSmall` would find after `key` turned exact, from the settled ranges before it. */
  private candidateExposesSmall(key: string, ranges: Map<string, [number, number]>): boolean {
    const { value } = this.cell(key);
    ranges.set(key, [value, value]);
    return this.tightenRanges(ranges, [...(this.equationLinks.get(key) ?? [])]).size > 0;
  }

  private component(key: string): ReadonlySet<string> {
    const cached = this.components.get(key);
    if (cached) return cached;
    const connected = new Set([key]);
    const pending = [key];
    for (let cursor = 0; cursor < pending.length; cursor++)
      for (const index of this.equationLinks.get(pending[cursor]!) ?? []) {
        for (const other of this.equations[index]!.keys())
          if (!connected.has(other)) {
            connected.add(other);
            pending.push(other);
          }
      }
    for (const member of connected) this.components.set(member, connected);
    return connected;
  }

  /** A component's counts in the order they were registered, which is the order they are searched. */
  private componentCells(component: ReadonlySet<string>): readonly string[] {
    let members = this.componentOrder.get(component);
    if (!members) {
      members = [...this.cells.keys()].filter((key) => component.has(key));
      this.componentOrder.set(component, members);
    }
    return members;
  }

  /** A witness is a private INTEGER change from the actual assignment, never a wire value.
   * Verify original equations independently of the floating-point search basis. Search failure
   * cannot approve a release; it only causes further protection or refusal of an exact candidate. */
  private validWitness(delta: IntegerWitness, exact: ReadonlySet<string>, withheld: ReadonlySet<string>): boolean {
    for (const [key, change] of delta) {
      if (!Number.isSafeInteger(change)) return false;
      const cell = this.cell(key);
      const alternative = cell.value + change;
      if (
        !Number.isSafeInteger(alternative) ||
        alternative < cell.minimum ||
        alternative > cell.maximum ||
        (exact.has(key) && change !== 0)
      )
        return false;
      if (cell.shown && !exact.has(key)) {
        if (alternative < 1) return false;
        if (cell.value < this.threshold && !withheld.has(key) && alternative >= this.threshold) return false;
      }
    }
    // An equation naming none of the changed counts still balances, so only the others are checked.
    const touched = new Set<number>();
    for (const [key, change] of delta)
      if (change !== 0) for (const index of this.equationLinks.get(key) ?? []) touched.add(index);
    for (const index of touched) {
      const equation = this.equations[index]!;
      let changed = 0n;
      for (const [key, coefficient] of equation) {
        const value = delta.get(key) ?? 0;
        if (value !== 0) changed += BigInt(coefficient) * BigInt(value);
      }
      if (changed !== 0n) return false;
    }
    return true;
  }

  private alternateWitnesses(
    protectedKeys: readonly string[],
    exact: ReadonlySet<string>,
    basis: SearchBasis,
    withheld: ReadonlySet<string>,
    previous: ReadonlyMap<string, IntegerWitness>,
    addedExact?: string,
    pairs = false,
  ) {
    const witnesses = new Map<string, IntegerWitness>();
    const missing = new Set(protectedKeys);
    // Equations/actual values/tag domains are unchanged, or widened during baseline fallback.
    // A previously checked alternative remains valid iff the new exact cell does not change.
    for (const [key, witness] of previous)
      if (!addedExact || (witness.get(addedExact) ?? 0) === 0) {
        witnesses.set(key, witness);
        missing.delete(key);
      }
    const cover = (delta: IntegerWitness) => {
      for (const [key, change] of delta)
        if (change !== 0 && missing.has(key)) {
          witnesses.set(key, delta);
          missing.delete(key);
        }
    };
    const tryDirection = (direction: ReadonlyMap<string, number>): boolean => {
      if (![...direction].some(([key, change]) => missing.has(key) && Math.abs(change) > EPSILON)) return false;
      for (let scale = 1; scale <= 8; scale++)
        for (const sign of [1, -1]) {
          const delta: IntegerWitness = new Map();
          let integer = true;
          for (const [key, value] of direction) {
            const scaled = value * scale * sign;
            const rounded = Math.round(scaled);
            if (!Number.isSafeInteger(rounded) || Math.abs(scaled - rounded) > EPSILON) {
              integer = false;
              break;
            }
            if (rounded !== 0) delta.set(key, rounded);
          }
          if (integer && this.validWitness(delta, exact, withheld)) {
            cover(delta);
            return true;
          }
        }
      return false;
    };
    // Unconnected measures and components with no fixed positive count have cheap exact
    // alternatives. Doubling a component respects homogeneous equations and exact zeroes;
    // it is accepted only when all emitted tag bounds also pass the independent check above.
    const visited = new Set<ReadonlySet<string>>();
    for (const key of [...missing]) {
      const component = this.component(key);
      if (visited.has(component)) continue;
      visited.add(component);
      if (component.size === 1) {
        tryDirection(new Map([[key, 1]]));
        continue;
      }
      if (![...component].some((member) => exact.has(member) && this.cell(member).value > 0)) {
        tryDirection(
          new Map(
            [...component]
              .filter((member) => this.cell(member).value !== 0)
              .map((member) => [member, this.cell(member).value]),
          ),
        );
      }
    }
    if (!missing.size) return { witnesses, missing };
    const relevant = new Set([...missing].map((key) => this.component(key)));
    const members = relevant.size === 1 ? this.componentCells([...relevant][0]!) : [...this.cells.keys()];
    // Finite search, shared across every protected key. Failure simply refuses that candidate.
    const free = [...new Set([...missing, ...members])].filter(
      (key) => !basis.rows.has(key) && relevant.has(this.component(key)),
    );
    // A direction can only move a missing count that is the free count itself or is built from it
    // through the basis. Any other direction proves nothing, so it is not worked out (pairs need all).
    const reaching = new Set(missing);
    if (!pairs) for (const key of reaching) for (const other of basis.rows.get(key)?.keys() ?? []) reaching.add(other);
    const directions: ReadonlyMap<string, number>[] = [];
    for (const freeKey of free.slice(0, 1024)) {
      if (!pairs && !reaching.has(freeKey)) continue;
      const direction = basis.direction(freeKey);
      directions.push(direction);
      tryDirection(direction);
      if (!missing.size) break;
    }
    // D-125: one free count rarely moves alone. A request that could have fallen in the next
    // reporting week must also leave this one, or an all-weeks total would change. Only when the
    // baseline fallback has nothing left to withhold (it would otherwise refuse the whole report)
    // try pairs: one count moved from one place to another. Every pair is still proved by
    // validWitness against the original equations and tag bounds, so a pair only adds proofs.
    if (pairs && missing.size) {
      const touching = directions.filter((direction) =>
        [...direction].some(([key, change]) => missing.has(key) && Math.abs(change) > EPSILON),
      );
      const combine = (first: ReadonlyMap<string, number>, second: ReadonlyMap<string, number>, sign: number) => {
        const combined = new Map(first);
        for (const [key, value] of second) {
          const next = (combined.get(key) ?? 0) + sign * value;
          if (Math.abs(next) < EPSILON) combined.delete(key);
          else combined.set(key, next);
        }
        return combined;
      };
      for (const first of touching) {
        for (const second of directions) {
          if (second === first) continue;
          if (tryDirection(combine(first, second, 1)) || tryDirection(combine(first, second, -1))) break;
        }
        if (!missing.size) break;
      }
    }
    return { witnesses, missing };
  }

  finish(): ReadonlyMap<string, ReleasedCount> {
    if (this.resolved) return this.resolved;
    const protectedKeys = [...this.cells]
      .filter(([, cell]) => cell.value > 0 && cell.value < this.threshold)
      .map(([key]) => key);
    const basis = new SearchBasis();
    for (const equation of this.equations) basis.insert(equation);
    const exact = new Set<string>();
    for (const [key, cell] of this.cells)
      if (cell.shown && cell.value === 0) {
        basis.insert(new Map([[key, 1]]));
        exact.add(key);
      }
    const withheld = new Set<string>();
    const aliases = new Map<string, Set<string>>();
    for (const partition of this.partitions)
      if (partition.parts.length === 1) {
        const left = partition.total;
        const right = partition.parts[0]!;
        const group = new Set([...(aliases.get(left) ?? [left]), ...(aliases.get(right) ?? [right])]);
        for (const key of group) aliases.set(key, group);
      }
    const propagateWithheld = () => {
      for (const key of withheld) for (const alias of aliases.get(key) ?? []) withheld.add(alias);
    };
    for (const partition of this.partitions) {
      if (!this.cell(partition.total).shown || partition.parts.some((key) => !this.cell(key).shown)) continue;
      const parts = smallNumberParts(partition.parts.map((key) => this.cell(key).value));
      parts.forEach((part, index) => {
        if (part === SMALL_NUMBER_NOT_SHOWN) withheld.add(partition.parts[index]!);
      });
    }
    propagateWithheld();
    // Tags alone can pin a small partition (for example four positive parts and a small total).
    // Before trying exact candidates, use the documented safe fallback on that connected
    // breakdown: stop saying its small cells are below the line. Semantic keys propagate it
    // everywhere, including alias equations and repeated weeks/pages.
    let verifiedWitnesses = new Map<string, IntegerWitness>();
    for (;;) {
      let missing = this.rangesExposeSmall(exact, withheld);
      if (!missing.size) {
        const proof = this.alternateWitnesses(protectedKeys, exact, basis, withheld, verifiedWitnesses);
        verifiedWitnesses = proof.witnesses;
        missing = proof.missing;
      }
      if (!missing.size) break;
      const connected = new Set([...missing].flatMap((key) => [...this.component(key)]));
      let changed = false;
      for (const key of connected) {
        const cell = this.cell(key);
        if (cell.shown && cell.value > 0 && cell.value < this.threshold && !withheld.has(key)) {
          withheld.add(key);
          changed = true;
        }
      }
      if (!changed) {
        // Ranges pinning a small cell cannot be answered by any witness.
        if (this.rangesExposeSmall(exact, withheld).size) throw new Error("Reporting tags cannot be released safely.");
        const proof = this.alternateWitnesses(
          protectedKeys,
          exact,
          basis,
          withheld,
          verifiedWitnesses,
          undefined,
          true,
        );
        if (proof.missing.size) throw new Error("Reporting tags cannot be released safely.");
        verifiedWitnesses = proof.witnesses;
        break;
      }
      propagateWithheld();
    }
    const candidates = [...this.cells]
      .filter(([key, cell]) => cell.shown && cell.value >= this.threshold && !withheld.has(key))
      .sort((a, b) => a[1].priority - b[1].priority);
    // The settled ranges of the bundle accepted so far; each candidate tightens its own copy.
    let settled = this.tagRanges(exact, withheld);
    this.tightenRanges(
      settled,
      this.equations.map((_, index) => index),
    );
    for (const [key] of candidates) {
      const pivot = basis.insert(new Map([[key, 1]]));
      exact.add(key);
      const ranges = new Map(settled);
      // No equation joins a count to another component, so only this one's small counts can change.
      const component = this.component(key);
      let exposed =
        protectedKeys.some(
          (hidden) => component.has(hidden) && reduce(new Map([[hidden, 1]]), basis.rows).size === 0,
        ) || this.candidateExposesSmall(key, ranges);
      if (!exposed) {
        const proof = this.alternateWitnesses(protectedKeys, exact, basis, withheld, verifiedWitnesses, key);
        exposed = proof.missing.size > 0;
        if (!exposed) {
          verifiedWitnesses = proof.witnesses;
          settled = ranges;
        }
      }
      if (exposed) {
        exact.delete(key);
        if (pivot) basis.remove(pivot);
      }
    }
    if (protectedKeys.some((key) => !verifiedWitnesses.has(key)))
      throw new Error("Reporting release has an unproved protected count.");
    this.resolved = new Map(
      [...this.cells]
        .filter(([, cell]) => cell.shown)
        .map(([key, cell]) => [
          key,
          exact.has(key)
            ? { kind: "exact", value: cell.value }
            : cell.value < this.threshold && !withheld.has(key)
              ? { kind: "small" }
              : { kind: "withheld" },
        ]),
    );
    return this.resolved;
  }

  /** Resolve only explicit measure tokens; numeric beds/durations/public place counts survive. */
  resolve<T>(value: T): unknown {
    if (!this.resolved) {
      const emitted = new Set<string>();
      const collect = (item: unknown): void => {
        if (Array.isArray(item)) {
          item.forEach(collect);
          return;
        }
        if (!item || typeof item !== "object") return;
        if (Object.keys(item).length === 1 && "reportingCount" in item) {
          emitted.add((item as ReportingCount).reportingCount);
          return;
        }
        Object.values(item).forEach(collect);
      };
      collect(value);
      for (const [key, cell] of this.cells) cell.shown = cell.shown && emitted.has(key);
    }
    const counts = this.finish();
    const visit = (item: unknown): unknown => {
      if (Array.isArray(item)) return item.map(visit);
      if (!item || typeof item !== "object") return item;
      if (Object.keys(item).length === 1 && "reportingCount" in item) {
        const count = counts.get((item as ReportingCount).reportingCount);
        if (!count) throw new Error("Unknown released reporting measure.");
        return count;
      }
      return Object.fromEntries(Object.entries(item).map(([key, child]) => [key, visit(child)]));
    };
    return visit(value);
  }
}
