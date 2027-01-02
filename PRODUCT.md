# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Swedish hobby growers with a mix of houseplants, balcony plants and garden plants. They are not experts. They check their phone briefly to see what needs doing today.

## Product Purpose

The user should not have to remember when a plant needs watering, pruning, fertilizing, bringing indoors or harvesting. The app says what needs doing and when. It succeeds when a quick look at "Idag" is enough to know what to do.

## Positioning

It tells you what your own plants need right now, based on species, care history and weather, instead of giving general plant facts.

## Operating Context

- An installable web app (PWA), used mainly on a phone.
- "Idag" sorts recommendations into needs doing today, soon, and nothing to do. Tapping "Klar" logs the task, and the next recommendation is worked out from that log.
- The other main areas are "Mina växter", "Skörd", "Kalender" and "Inställningar".
- Users sign in with an account shared across the Isaly apps.

## Capabilities and Constraints

- A rule engine gives recommendations for frost, watering, fertilizing and harvest.
- Weather is mock data today. Do not present it as a real forecast in new copy or marketing.
- Push notifications are not sent yet.
- AI identifies a plant from a photo. Nothing is saved as a plant until the user confirms or corrects the result.
- AI assesses disease, pests and nutrient deficiency on a saved plant. The result enters the plant's history only when the user chooses to save it.
- Identification and diagnosis are separate features and stay separate.
- The app is a beta without paid features.
- Shared Isaly rules (sign-in, legal pages, feedback, installation) live in the Isaly App Foundation; see `CLAUDE.md`.

## Brand Commitments

- The name is Plant Care Assistant.
- The interface is in Swedish only.
- Wording is careful: "kontrollera", "börjar närma sig". It never claims more certainty than the app has.

## Evidence on Hand

- Example data for a new account: `src/services/demoData.ts` (seven plants, care history and a harvest).
- App icons: `public/icon.svg` and `public/icon-*.png`.
- The repository holds no testimonials, user numbers, press or case studies. Do not invent any.

## Product Principles

1. Lead with what to do now, then explain why.
2. Base advice on the user's own plants, not on general facts.
3. Be honest about uncertainty.
4. AI suggests; the user decides what is saved.
5. Design for a short check on a phone first.

## Accessibility & Inclusion

Target: WCAG 2.2 AA. This is a goal set on 2027-01-01; the existing interface has not been audited against it.
