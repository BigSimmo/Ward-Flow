import { Home } from "lucide-react";
import { Badge, Card, CardHead } from "@/components/wf";
import {
  STEP_DOWN_SAMPLE_NOTE,
  STEP_DOWN_SAMPLE_PLACES,
  type StepDownPlace,
} from "./discharge-step-down-places-sample";
import styles from "./discharge-step-down-places.module.css";

/*
 * Step-down and hostel places (mock-up, item 139). SAMPLE data, read only. Not a booking, not a
 * ranking, and it never suggests where a person should go (D-71): rows keep the sample's order.
 */
export function DischargeStepDownPlaces({ places = STEP_DOWN_SAMPLE_PLACES }: { places?: readonly StepDownPlace[] }) {
  return (
    <Card className={styles.card} aria-label="Step-down and hostel places" data-testid="ward-discharge-step-down">
      <CardHead
        icon={Home}
        title="Step-down and hostel places"
        level={2}
        meta={
          // Review fix (18 Dec 2026): one Sample badge in the head, not "(synthetic)" on every row.
          <span>
            <Badge size="sm">Sample</Badge> {STEP_DOWN_SAMPLE_NOTE}
          </span>
        }
      />
      <ul className={styles.rows}>
        {places.map((place) => (
          <li key={place.id} className={styles.row}>
            <span className={styles.name}>{place.name}</span>
            <span className={styles.meta}>
              {place.type} · {place.area} · as at {place.asAt}
            </span>
            <span className={styles.side}>
              <Badge size="sm" variant="mono">
                {place.placesFree}
              </Badge>{" "}
              {place.placesFree === 1 ? "place free" : "places free"}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
