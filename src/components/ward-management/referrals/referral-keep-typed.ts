import { useEffect, useRef, useState } from "react";

/**
 * Item 68 (18 Dec 2026): a person added inside the referral form keeps the answers already typed
 * into the referral's own fields, where the new person's details give none. Narrow case only:
 * nothing is carried when another person was already on the form, and a value the new person's own
 * details give always wins. The kept answers stay in their normal fields, so they are seen and can
 * be changed before sending, and the form says which were kept.
 */
export type TypedBeforeAdd = {
  ageBand: string;
  catchmentSuburb: string;
  catchmentTeam: string;
  catchmentService: string;
  catchmentConfirmed: boolean;
  homeRegion: string;
  referralSex: string;
  referralGender: string;
};

/** What the new person's own details already gave. */
export type FromNewPerson = { ageBand: string; suburb: string; sex: string; gender: string };

type Setters = {
  setAgeBand: (value: never) => void;
  setCatchmentSuburb: (value: string) => void;
  setCatchmentTeam: (value: never) => void;
  setCatchmentService: (value: never) => void;
  setHomeRegion: (value: never) => void;
  setCatchmentConfirmed: (value: boolean) => void;
  setReferralSex: (value: never) => void;
  setReferralGender: (value: never) => void;
};

/** Puts back each typed answer the new person did not give; returns the kept answers by field name. */
export function keepTypedAnswers(typed: TypedBeforeAdd, given: FromNewPerson, set: Setters): Record<string, string> {
  const kept: Record<string, string> = {};
  if (!given.ageBand && typed.ageBand) {
    set.setAgeBand(typed.ageBand as never);
    kept["age band"] = typed.ageBand;
  }
  if (!given.suburb && typed.catchmentSuburb) {
    set.setCatchmentSuburb(typed.catchmentSuburb);
    set.setCatchmentTeam(typed.catchmentTeam as never);
    set.setCatchmentService(typed.catchmentService as never);
    set.setHomeRegion(typed.homeRegion as never);
    set.setCatchmentConfirmed(typed.catchmentConfirmed);
    kept["suburb"] = typed.catchmentSuburb;
  }
  if (given.sex === "Not recorded" && typed.referralSex !== "Not recorded") {
    set.setReferralSex(typed.referralSex as never);
    kept["sex"] = typed.referralSex;
  }
  if (given.gender === "" && typed.referralGender !== "") {
    set.setReferralGender(typed.referralGender as never);
    kept["gender"] = typed.referralGender;
  }
  return kept;
}

/** The kept answers still holding their value, for the "Check it" note. */
export function keptTypedStillHeld(
  kept: Record<string, string>,
  now: { ageBand: string; suburb: string; sex: string; gender: string },
): string[] {
  const held: Record<string, string> = {
    "age band": now.ageBand,
    suburb: now.suburb,
    sex: now.sex,
    gender: now.gender,
  };
  return Object.entries(kept)
    .filter(([name, value]) => held[name] === value)
    .map(([name]) => name);
}

/** The slice of the drawer's state this part reads and writes. */
type DrawerSlice = Setters & {
  noPatientChosen: boolean;
  patientAddedInForm: boolean;
  activePatientKey: string;
  ageBand: string;
  catchmentSuburb: string;
  catchmentTeam: string;
  catchmentService: string;
  catchmentConfirmed: boolean;
  homeRegion: string;
  referralSex: string;
  referralGender: string;
};

/**
 * Watches the form: while nobody is chosen it remembers what was typed; when a person is added
 * inside the form it puts back each remembered answer their details did not give. Returns the names
 * of the kept answers still holding their value, for the "Check it" note.
 */
export function useKeepTypedOnAdd(s: DrawerSlice): string[] {
  const typed = useRef<TypedBeforeAdd | null>(null);
  const appliedFor = useRef<string | null>(null);
  const [kept, setKept] = useState<Record<string, string>>({});
  useEffect(() => {
    if (s.noPatientChosen) {
      typed.current = {
        ageBand: s.ageBand,
        catchmentSuburb: s.catchmentSuburb,
        catchmentTeam: s.catchmentTeam,
        catchmentService: s.catchmentService,
        catchmentConfirmed: s.catchmentConfirmed,
        homeRegion: s.homeRegion,
        referralSex: s.referralSex,
        referralGender: s.referralGender,
      };
    } else if (!s.patientAddedInForm) {
      // Someone else was chosen: answers typed before are theirs to change, never carried on.
      typed.current = null;
    }
  });
  const { patientAddedInForm, activePatientKey } = s;
  useEffect(() => {
    if (!patientAddedInForm) {
      appliedFor.current = null;
      return;
    }
    if (appliedFor.current === activePatientKey || !typed.current) return;
    appliedFor.current = activePatientKey;
    setKept(
      keepTypedAnswers(
        typed.current,
        { ageBand: s.ageBand, suburb: s.catchmentSuburb, sex: s.referralSex, gender: s.referralGender },
        s,
      ),
    );
  }, [patientAddedInForm, activePatientKey]); // eslint-disable-line react-hooks/exhaustive-deps
  return keptTypedStillHeld(kept, {
    ageBand: s.ageBand,
    suburb: s.catchmentSuburb,
    sex: s.referralSex,
    gender: s.referralGender,
  });
}
