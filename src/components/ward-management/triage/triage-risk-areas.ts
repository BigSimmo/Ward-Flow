import { CLINICAL_VALUES } from "@/components/ward-management/ward-clinical-values";

/*
 * The RAMP factors by area, apart from the rest of the form's lists (`triage-risk-data.ts`), so a page
 * that only names a signed triage's risks does not load the whole form (phone size limits).
 */

type Factor = readonly [id: string, name: string];
export type RiskArea = { id: string; name: string; bg: readonly Factor[]; now: readonly Factor[] };

/** Every RAMP factor, by area: background (history) and now (current). */
export const AREAS: readonly RiskArea[] = [
  {
    id: "general",
    name: "General",
    bg: [
      ["mpi", "Major psychiatric illness"],
      ["pd", "Diagnosed personality disorder"],
      ["aod", "Significant alcohol or drug use"],
      ["med", "Serious medical condition"],
      ["id", "Intellectual disability or cognitive deficit"],
      ["bd", "Behavioural disorder under 18"],
      ["ca", "Childhood abuse or maladjustment"],
    ],
    now: [
      ["dis", "Disorientation or disorganisation"],
      ["imp", "Disinhibited, intrusive or impulsive"],
      ["intox", "Intoxication or withdrawal"],
      ["pain", "Significant physical pain"],
      ["agit", "Distress or agitation"],
    ],
  },
  {
    id: "suicide",
    name: "Suicide and self-harm",
    bg: [
      ["att", "Previous suicide attempts"],
      ["sh", "Other self-harm"],
      ["fh", "Family history of suicide"],
      ["sep", "Separated, widowed or divorced"],
      ["iso", "Isolated or unsupported"],
    ],
    now: [
      ["life", "Recent significant life events"],
      ["hope", "Hopelessness or despair"],
      ["dist", "High distress"],
      ["idea", "Suicidal ideas"],
      ["shnow", "Self-harming"],
      ["plan", "Current plan or intent"],
      ["means", "Access to means"],
    ],
  },
  {
    id: "violence",
    name: "Violence and aggression",
    bg: [
      ["prev", "Previous violence"],
      ["weap", "Previous use of weapons"],
      ["for", "Forensic history"],
      ["vid", "Previous violent ideation"],
      ["pred", "Predatory behaviour"],
    ],
    now: [
      ["cur", "Recent or current violence"],
      ["cmd", "Command hallucinations"],
      ["vro", "Violence restraining order"],
      ["para", "Paranoid ideas about others"],
      ["intent", "Intent to harm others"],
      ["ang", "Anger or agitation"],
      ["ctl", "Reduced self-control"],
      ["vmeans", "Access to means"],
      ["vuln", "Contact with vulnerable people"],
    ],
  },
  {
    id: "other",
    name: "Vulnerability and other",
    bg: [
      ["abs", "Absconding"],
      ["vic", "Physical or sexual victimisation"],
      ["fin", "Financial vulnerability"],
      ["fall", "Falls or accidents"],
      ["harmch", "Harm to children or dependants"],
      ["exp", "Exploitation"],
      ["negl", "Neglect of a serious medical condition"],
      ["nonad", "Non-adherence"],
      ["fdvh", "Family and domestic violence"],
      ["home", "Risk of homelessness"],
      ["nfa", "No fixed address"],
    ],
    now: [
      ["leave", "Wants to leave hospital"],
      ["sexex", "Vulnerable to sexual exploitation"],
      ["delu", "Current delusional beliefs"],
      ["phys", "Physical illness"],
      ["parent", "Parent or carer of children"],
      ["self", "Self-neglect"],
      ["nonadn", "Not taking treatment"],
      ["judg", "Impaired judgement or self-control"],
      ["fdvn", "Family and domestic violence"],
      ["homen", "Risk of homelessness"],
      ["nfan", "No fixed address"],
      ["drive", "Driving"],
      ["recdis", `Recent discharge (${CLINICAL_VALUES.recentDischargeRisk.value} days)`],
      ["sexsafe", "Sexual safety concern"],
    ],
  },
];

/** Full factor names and area names, keyed `area.kind.factor` and `area`. */
export const FACTOR_NAME: Readonly<Record<string, string>> = Object.fromEntries(
  AREAS.flatMap((area) =>
    (["bg", "now"] as const).flatMap((kind) => area[kind].map(([id, name]) => [`${area.id}.${kind}.${id}`, name])),
  ),
);
export const AREA_NAME: Readonly<Record<string, string>> = Object.fromEntries(AREAS.map((a) => [a.id, a.name]));
