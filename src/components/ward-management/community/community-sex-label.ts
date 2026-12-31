/**
 * The recorded sex as a community list prints it: M or F only for Male or Female, any other recorded
 * term in full, and nothing when none is recorded. Never guesses F from "not Male".
 */
export function communitySexLabel(sex: string | null | undefined): string {
  if (!sex || sex === "Not recorded") return "";
  if (sex === "Male") return "M";
  if (sex === "Female") return "F";
  return sex;
}
