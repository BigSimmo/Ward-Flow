/** D-706: who acted on a ward from another desk, by role, never by name. */
export const ACTED_BY: Readonly<Record<string, string>> = {
  ward: "a covering nurse",
  bed_manager: "the site bed manager",
  coordinator: "the bed coordinator",
};
