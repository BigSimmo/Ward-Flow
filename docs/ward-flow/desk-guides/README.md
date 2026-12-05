# BedChart desk guides

<!-- last-checked: 2026-12-03 -->

_Updated 2026-12-03 - every guide re-checked against source on `main` at `30be6d0`: menus, phone bars and renamed buttons corrected. Not re-checked in a browser. 2026-11-10 - the four every-desk guides added to the index._

One printable page for each desk. Each guide says what the desk sees first, the jobs it does most,
what it cannot do, and how to tell that a change was saved.

_Written 2026-10-24 from source on `main`; Documentation owns. On 2026-10-26 each desk's first
screen, main menu and phone bar were checked in a browser (1440 wide and a 390 wide phone) against
these guides, and the guides were corrected. Names inside dialogs were checked against the source.
Re-check every guide after clinician testing, and whenever a step on screen changes._

| Desk                                | Guide                                              | Lands on    |
| ----------------------------------- | -------------------------------------------------- | ----------- |
| Bed coordinator                     | [flow-coordinator.md](flow-coordinator.md)         | Home        |
| Site bed manager                    | [site-bed-manager.md](site-bed-manager.md)         | Capacity    |
| Ward (nurse in charge)              | [ward.md](ward.md)                                 | My ward     |
| ED mental health clinician          | [emergency-department.md](emergency-department.md) | My ED board |
| Community team                      | [community-team.md](community-team.md)             | My team     |
| Transport officer                   | [transport-officer.md](transport-officer.md)       | My jobs     |
| Executive (read only)               | [executive.md](executive.md)                       | Statistics  |
| Access admin                        | [access-admin.md](access-admin.md)                 | Governance  |
| Bed meeting TV board (display only) | [tv-board.md](tv-board.md)                         | Bed meeting |

For every desk:

| Topic                                      | Guide                                                      |
| ------------------------------------------ | ---------------------------------------------------------- |
| Colour code, display settings and keyboard | [accessibility.md](accessibility.md)                       |
| Keys and interactions                      | [interactions.md](interactions.md)                         |
| Common questions                           | [common-questions.md](common-questions.md)                 |
| Why can't I open this?                     | [why-cant-i.md](why-cant-i.md)                             |
| First 30 minutes with a new user (trainer) | [trainer-first-30-minutes.md](trainer-first-30-minutes.md) |
| One-page quick card for each desk          | [quick-cards.md](quick-cards.md)                           |

> [!NOTE]
> **Eight staff accounts, nine desks:** The eight staff desks have individual accounts seeded in Supabase (`*@stoicable.com`). The ninth desk (Bed meeting TV board) is a shared kiosk display opened from Capacity or direct URL `/bedchart/bed-meeting`. It requires no dedicated account; sign in using a Coordinator or Site Bed Manager account. TV Unlock requires the account's password.

## Where these come from

- The desks and what each may open are in the role access table,
  `src/components/ward-management/ward-role-access.ts`, and the actions each desk may record are in
  `src/components/ward-management/ward-flow-event-roles.ts`.
- The menu names are in `src/components/ward-management/shell/ward-rail-entries.ts`.
- Access rules follow decision D-80 in [decisions.md](../decisions.md). The longer
  [coordinator guide](../coordinator-guide-v2.md) has more background.
- What changed for staff recently is in [STAFF-RELEASE-NOTES.md](../STAFF-RELEASE-NOTES.md).

## Keeping them true

- A change that alters a step on screen updates the matching guide in the same change
  ([definition of done](../definition-of-done.md)).
- Keep each guide to one printed page. Use the app's own words for buttons and screens.
- Never add risk scores, suggested wards, automatic placement, queue re-sorting, computed legal
  times or patient details. BedChart does none of these.
- A bed kept for an incoming patient is **Pulled**, with a pull time limit. "Held" is only for a
  patient's own bed while they are on leave or absent.

_Prototype on synthetic data. Not for real patients._
