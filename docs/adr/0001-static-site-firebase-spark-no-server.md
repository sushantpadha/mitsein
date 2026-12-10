# Static site on GitHub Pages with Firebase Spark, no server

Mitsein is a static site on GitHub Pages that talks directly to Firebase (Realtime Database for sync and presence, Google sign-in for identity) on the free Spark plan. There is no server of our own and no Cloud Functions. This keeps hosting free and the moving parts few, at the cost of anything that needs a trusted server: all rules live in Firebase security rules, and system notifications only fire while a Mitsein page is open (in the background). True Web Push to closed tabs and iOS would need Cloud Functions on the paid Blaze plan, and is deliberately left out of v1.

## Consequences

- Everyone signs in with Google, so a Member keeps the same identity across devices and security rules can key off the uid.
- iOS users and closed tabs get no system notification; missed Actions must be visible when the Member next opens the Room.
