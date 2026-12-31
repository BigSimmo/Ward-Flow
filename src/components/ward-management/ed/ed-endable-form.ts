import { currentLegalPosition } from "@/components/ward-management/ward-legal-form-progression";
import type { Movement } from "@/components/ward-management/ward-model";

/** The current form a person may still end from the board, or undefined. */
export function endableFormCode(movement: Movement): string | undefined {
  const position = currentLegalPosition(movement);
  return position.ended || movement.closure ? undefined : position.form?.code;
}
