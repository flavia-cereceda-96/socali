# Calendar refresh

- [x] Replace the default month display with a two-week grid, event chips, reply indicators and multi-day bars.
- [x] Preserve month navigation, friend availability and day details.
- [x] Verify calendar date rules and signed-in desktop/mobile interaction.
- [x] Compress both weeks for a mobile-first layout with all seven days visible.

# Split calendar redesign

- [x] Replace crowded cells with a compact selected-date grid and event dots.
- [x] Show a daily timeline with event details, friend availability, and date-prefilled creation.
- [x] Verify signed-in calendar selection, navigation, real-event opening, and phone layout.

# Native push notifications

- [x] Connect Firebase and mirror activity alerts into preference-aware native push delivery.
- [x] Add native FCM registration, safe tap navigation, Settings preferences, and Capacitor configuration.
- [x] Add friend alerts and idempotent scheduled day-of/poll-closing reminders.
- [x] Verify permissions, preferences, dispatch guards, and signed-in Settings; document Apple/Firebase device setup blockers.
- [ ] Native transport and device flows: requires GoogleService-Info.plist, Apple signing/APNs key setup, and a real iPhone.

# App Store readiness

- [x] Correct safe areas, phone input sizing, and public sharing/auth links.
- [x] Add public privacy, terms, and approved support email links.
- [x] Add authenticated permanent account deletion and two-step confirmations.
- [x] Add reporting, blocking, blocked-content suppression, and admin report review.
- [x] Verify safety rules and signed-in report, moderation, block/unblock, and deletion guard flows without deleting the owner's account.
- [ ] Legal owner identity and legal-text approval: waiting on owner details and review.
- [ ] Native device validation (including disposable-account deletion, photo permissions, speech support, and auth return handling) and App Store privacy disclosures: requires owner's Apple/native setup.
- [ ] Operational moderation and pre-publication content filtering strategy: requires owner policy and ongoing review; report/block controls alone do not guarantee App Store approval.
# Landing & login redesign

- [x] Landing: flat illustration, English-first copy, benefit boxes and language toggle removed.
- [x] Login: matching flat illustration with distinct animation and composition.

## Home top rebuild
- [x] Greeting header, hero next-plan card with Cal, Needs you card; remove scorecards + feedback banner (feedback link to Profile)

# Display names & profiles

- [x] Optional display name shown everywhere, set in Edit profile and onboarding.
- [x] Rebuild own Profile page in new style.
- [x] Rebuild other person's profile page in new style.

# Sticker-style welcome & login

- [x] Welcome page: mint background, tilted plan-sticker collage with Cal, headline, ink Get started.
- [x] Login page: mint header with Cal "Welcome back!" bubble, labelled fields, ink Log in button.

# People-first Home

- [x] Promote Your people below the greeting; replace hero/week strip with next-seven-day plans.
- [x] Add recent attended-plan memories using existing shared photos and attendee faces.
- [x] Verify date/attendance rules and signed-in Home on desktop and phone; unavailable example photos fall back to plan stickers.

# Home hero card restored

- [x] Bring back the top plan card (next upcoming plan) above Your people; mascot sits on a white sticker so it contrasts with the purple card.

# Calendar palette

- [x] Replace the dark green on the calendar (selected day, today, event dots, Today pill) with the dark purple/ink scheme.

## Mobile app (App Store)

- [x] Upgrade the web app to TanStack Start (required before a phone app can be added)
- [x] Add the native phone app to this project (app ID com.cali.app, Cali's colours, font, icon and welcome screen)
- [x] Phone app log in with the same accounts as the web app, and the bottom bar: Home, Calendar, Friends, Profile and New plan
- [x] Phone app screens: Home (next plan, replies needed, coming up), Calendar (month with plan dots), New plan (day, time, place, invite friends), Friends (list, requests, search and add), Profile (sign out)
- [x] Phone app: create an account (username, bio and photo, email code), forgot password, and delete account
- [x] Phone app: plan detail (guests, comments, photos, polls), groups, edit profile and settings, notifications, privacy policy screen
- [x] Publish the web app so installed phone builds can reach the new plans, friends and profile data (live site answers the phone's requests since 22:05 on 18 Dec)
- [ ] Store listing text and a first check on an iPhone
- [x] Connect the App Store Connect account and link it to this project
- [ ] Create the app record for com.socialcali.mobile in App Store Connect (none exists yet), then upload a first build to TestFlight from Publish → App Store — waits on the user
- [x] Phone app opens in light mode by default, with a Dark mode switch in Settings (asked 20:19)
- [x] First App Store screenshot (Home with sample plans) in expo/assets/app-store/
- [x] Second App Store screenshot (a different screen, sample content) as screenshot-2.png (asked 20:21)
- [x] App Store screenshots: profile pictures for sample people and AI photos for Memories (asked 20:23)
- [x] App Store screenshot set: welcome, home, calendar, new plan, plan details, profile, friends (asked 20:25)
- [x] Profile: friends carousel, past plans capped at 5 with Show all, and a "Haven't seen in a while" carousel with Suggest a plan (asked 20:31)
- [x] TestFlight feedback: Home, Calendar, Friends and Profile no longer draw under the iPhone's clock and battery (checked on the iPhone simulator)
- [x] TestFlight feedback 22:18 and 22:20: plan details and every other screen with a Back bar start below the bar, and Profile's last cards clear the bottom bar (checked on the iPhone simulator)
- [x] TestFlight feedback 22:18, slow loading: plan details, your profile, a friend's profile, groups and notifications read their data side by side instead of one read after another; Home shows plans without waiting for Memories
- [ ] Faster loading: not yet tried signed in (no test account); reaches installed builds once the web app is published
- [ ] Upload the fixed version to TestFlight from Publish → App Store → Upload to TestFlight — waits on the user

# LinkedIn video

- [x] First cut: 28 s, 4:5, voiceover, music and captions.
- [x] Second cut that opens on the Home screen before creating a plan.

# Phone push notifications

- [x] iPhone asks for permission, registers the device, opens the right screen on tap, with a switch in Settings (not yet tried on a real iPhone).
- [ ] Server sends to iPhones through Apple directly: Apple refused the key that was saved (InvalidProviderToken); waits on a key with Apple Push Notifications ticked and its matching Key ID, then a try on a real iPhone.

# Date colours and languages (asked 21:51, 20 Dec)

- [x] Plans on the same day share a date colour and different days differ, on the phone app and web Home.
- [x] Phone app in English, Spanish and French: chosen on the welcome screen and in Settings, saved to the account, with dates in that language (tried in Quick view on Welcome and Home; Settings switch not tried signed in).
- [ ] Privacy notice and terms text is still English only: waits on approved Spanish and French legal text.

# Home card and date colours (asked 22:11, 20 Dec)

- [x] Home next-plan card back to purple, still straight and with the date.
- [x] Date colour choice in Settings on the phone app: Classic, Blues, Greens, Greys, remembered on the device.

# Friend availability on the phone calendar (asked 22:17, 20 Dec)

- [x] Search friends on Calendar and see their busy days as dots only, with busy/free for the chosen day (tried in Quick view with sample friends; the lookup checked against real data; not tried signed in or on an iPhone).

# RSVP signals, nudges and comment alerts

- [x] Color-code going / can't go / invited on the phone's plan screen.
- [x] Let organisers nudge one pending guest or all of them, with a push.
- [x] Send a push to everyone on a plan when someone comments.

# Public holidays on the calendar (asked 20 Dec)

- [x] Person picks their country (sign-up and Settings); country-wide holidays show on the phone calendar in their own color, with long weekends pointed out (tried in Quick view with sample holidays; the live lookup for a signed-in account not tried).

# Plans, places, languages and shared calendars (phone)

- [x] Dutch and German, with the language chosen from a dropdown (sign-up and Settings).
- [x] Plans that run over several days: end day when making or editing a plan, shown as a range.
- [x] A named link on a plan ("Buy tickets here").
- [x] Free place search when typing where a plan is; tapping the place opens the phone's map.
- [x] Shared calendars between two friends: request, accept, stop; plan names and times on the calendar.
- [x] Link name is typed by the person making the plan (one link per plan).

# Poll correction (two phases: vote, then going)

- [ ] Database: poll status, who voted, option rules, set the plan in one go, reminders, link read limited to organisers.
- [ ] Server operations: create with poll settings, send votes, add/remove option, set plan, free friends per day, nudges.
- [ ] Phone: organiser sets up the poll in steps (create screen).
- [ ] Phone: friends vote one question per screen, plan page, home, in-app invite.
- [ ] Phone: organiser follows votes and picks the winners.
- [ ] Link page without the app: vote per question, thank-you, closed, set.
- [ ] Website app pages follow the same rules.
- [ ] Notification texts, analytics, translations.
- [ ] Tests and type checks.

# Calendar day view and unavailable time (phone, asked 1 Jan 2027)

- [x] Step 1: day by the hour under the month, unavailable days or hours with a private label, friends see busy hours only.
- [ ] Step 1 leftover: free-friend counts for time votes by the hour (day votes already count whole-day blocks).
- [x] Step 2: repeating unavailable time and recurring plans with their own answers and an optional vote before each date (tried in Quick view and with two test accounts; not on an iPhone).
- [ ] Step 2 leftover: the website has no repeat controls, and editing a repeating plan changes one date only.

# Partly answered votes (asked 2 Jan 2027)

- [x] Skipping a question is not "None of these": the person shows as still to vote on it (phone Home, plan page, link page, website); "None of these" has its own count; a removed option reopens the question (tried in Quick view and with two test accounts; not on an iPhone).
- [ ] Leftover: reminders and nudges still go only to people who haven't voted at all, not to people with a question left.

