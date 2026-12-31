# Desk guide: Access admin

<!-- last-checked: 2026-12-19 -->

You give staff access to the right desk and place. You never see patients.

## What you see first

**Governance**, which lists overrides, refused actions and record access waiting for review.
When people have asked for access, it says how many requests are waiting, for example "2 access
requests waiting". Answer them under **Staff access**, which is in your menu and in **Settings**.
On a phone, the bar at the bottom has **Governance, Staff access** and **Activity**; **Settings**
is under **Menu**.

## Jobs you do most

1. **Answer a request.** When someone asks for access, press **Give for 90 days** or **Decline**.
2. **Give a role.** Choose the person, one desk (for example Nurse in charge) and one place (for
   example their ward), then press **Give role**. Every grant has an end date within a set ceiling.
3. **Cover.** You don't give cover from this desk. A bed coordinator, or a nurse in charge or ED
   clinician for their own ward or ED, uses **Give cover** and **End cover**.
4. **Remove access.** Press **Remove** when a person changes job or leaves.
   **At night, or whenever no access admin is there,** staff ring the statewide bed coordinator, at
   any hour, to get access or to end someone's access. That desk can also give and remove roles.
5. **Check the list.** Review who holds which desk and place, and when each grant ends.

## A ward TV account

Off until Josh switches it on. A ward TV shows one ward's board, read only, and stays signed in. It
belongs to the ward, not a person. Patient names show in full, as on the wall now.

To switch it on (Josh, once):

1. Set `WARD_TV_SIGN_IN` to `on` on the backend service.
2. Set `NEXT_PUBLIC_WARD_TV_SIGN_IN` to `on` on the website, then rebuild it.

For each TV:

1. Josh creates a new sign-in account for the TV. Never reuse a person's account.
2. Under **Staff access**, **Give a role**: enter the TV's account id, choose **Ward TV** and one ward.
   An account that holds any other role is refused.
3. On the TV, open the sign-in page, press **Set up a ward TV** and sign in with the TV's account.
   Any other account is signed straight out.

To cut a TV off, press **Remove** beside its role. The TV loses the board at its next read. A TV that
is offline keeps its last board until it reconnects, so switch it off as well.

## What you cannot do

- You cannot open patient records, referrals or bed boards.
- You cannot break glass on a record.
- You cannot record any clinical or bed flow action.

## Saved, or not

- After a change, a short message says it was recorded.
- On a shared board a small "Saving…" note shows while a save goes through. If it takes longer
  than 8 seconds, or you are offline, the status line warns you not to reload.
- If the connection is slow, a line says "Slow connection. Saves may take longer than usual. Keep
  this page open." Wait; it clears when replies speed up.
- If it reads "Connection unavailable, so changes are switched off." and shows **Retry**: stay on the
  page and press **Retry**. Do not reload. Reloading loses the unconfirmed change.
- A message saying a change was not recorded means nothing changed. Read the reason and try again.

Grants work straight away in this prototype. Extra controls on role grants before any real data are still to be decided.

_Prototype on synthetic data. Not for real patients._
