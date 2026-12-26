# New-hospital onboarding checklist

For: the pilot lead and whoever brings a new hospital or health service into BedChart. Status: draft checklist
(53-3, 5 December 2026). Owner: pilot lead (to be named).

_Created 2026-12-05 - one page that points to the existing homes; Documentation owns._

BedChart is a prototype with invented patients only. Joining a new hospital changes none of that. This page
collects what a site must supply and confirm, and links to the document that owns each step. It sets no new
rule and makes no clinical claim.

## 1. Before anything is set up

- [ ] The pilot lead names the site contact, the access admin and a deputy, and the trainer
      ([account process](account-process.md)).
- [ ] The site agrees the pilot is shadow only: the whiteboard stays the record
      ([pilot pack](README.md)).
- [ ] Nobody types real patient details anywhere, including on forms and in chat. Real data needs the separate
      [real-data go/no-go](../governance/REAL-DATA-GO-NO-GO.md).

## 2. Ward data sheet (the site fills this in)

Every ward figure in the app is sample data until a site confirms it
([pre-pilot site checklist](../pre-pilot-site-checklist.md)). For each ward the site supplies:

| Item                                            | Notes                                          |
| ----------------------------------------------- | ---------------------------------------------- |
| Ward name and hospital, as staff say them       | Used in lists, search and handover             |
| Bed count, and which beds are locked            | A site's own figure, not a gazetted capacity   |
| Single-sex or mixed                             | Placement lists lean on this                   |
| Authorisation for involuntary patients          | Confirmed by the site, never assumed           |
| One-to-one (specialling) and high-acuity places | As the ward runs them today                    |
| Service hours for discharge-related services    | Shown against discharge dates                  |
| Who answers for the ward, by role (not by name) | Roles only; names stay out of shared documents |

When a site answers, change `src/components/ward-management/ward-sites.ts` in its own reviewed branch, then tick
the line in the pre-pilot checklist. No seed data changes until the site answers.

The answer about involuntary patients goes in `SITE_AUTHORISATION_ANSWERS` in
`src/components/ward-management/ward-authorisation.ts` instead. BedChart always shows the Chief Psychiatrist's
register; where the site's answer differs, the access admin sees it in Settings, Staff access (D-689). Changing
`authorised` in `ward-sites.ts` changes nothing on screen.

A saved workspace keeps its old ward names and bed numbers until the
[ward details update](../../../backend/ward-flow/README.md#updating-ward-details-in-a-saved-workspace) is run.

## 3. People and access

- [ ] Each person asks for access with the request form in the [account process](account-process.md).
- [ ] The line manager confirms the desk and place; the access admin gives the role; the sign-in administrator
      creates the account.
- [ ] Each person shows the [competency check](competency-check.md) before using the pilot.
- [ ] The monthly [access review](../governance/ACCESS-REVIEW.md) is booked.

## 4. Hospital systems

- [ ] The site's IT contact has read the [hospital interface page](../HOSPITAL-INTERFACE.md). No connection to a
      hospital system exists or is approved (D-331); the page says what the code does today.
- [ ] If the site wants to discuss a feed later: which real identifier it would send, its ward-code table and the
      transport it prefers are noted as questions, not commitments.

## 5. Desks and training

- [ ] Each desk has its [quick-start sheet](quick-start/README.md) and [desk guide](../desk-guides/README.md).
- [ ] Staff know the [known issues](known-issues.md) and the [what's new notes](../STAFF-RELEASE-NOTES.md).

## 6. Safety, privacy and operations

- [ ] Everyone knows the one [safety incident route](safety-incident-route.md) and the
      [incident log](incident-log.md).
- [ ] The [breach plan](breach-plan.md) names the site's contacts.
- [ ] The site knows how the service is run, backed up and restored
      ([operations runbook](../OPERATIONS-RUNBOOK.md), [retention and backup](../RETENTION-AND-BACKUP.md)).

## 7. Sign-off for the shadow pilot

- [ ] Sections 1 to 6 are ticked, with the date and who confirmed each.
- [ ] The pilot lead records the start date. Josh decides anything about real data, clinical use or spending.
