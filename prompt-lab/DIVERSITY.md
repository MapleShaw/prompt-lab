# Diversity And Discretization Rules

The project needs controlled randomness so successful mechanics do not collapse into one repeated look. The current failure mode is clear: `lifestyle-social-content` learned camera-roll realism, but it also overfit to Korean-looking subjects and Seoul/Japan-like settings.

This file defines discrete randomization axes that future runs should rotate through.

## Core Rule

Keep the winning mechanics, randomize the surface world.

For example, keep:

- private camera-roll feeling
- imperfect iPhone snapshots
- failed selfies
- travel fragments
- night blur
- hotel mirror mess
- foreground glass/plastic/window
- warm emotional imperfection

But vary:

- region/city
- subject styling and appearance
- season/weather
- trip type
- social relationship
- urban texture
- color palette
- image medium

## Subject Randomization

Avoid defaulting to "adult Korean woman". Use broader adult subject descriptions unless the scene specifically requires a Korean context.

Recommended subject pools:

- adult woman with Mediterranean summer styling
- adult woman with Southeast Asian city-trip styling
- adult woman with European hostel/backpacking styling
- adult woman with Latin American beach-town styling
- adult woman with North American road-trip styling
- adult woman with Middle Eastern resort/city-break styling
- adult woman with African coastal-city styling
- adult woman with mixed urban global-streetwear styling
- adult couple from a non-specific international travel context
- adult friend group, with one clear main subject

Do not over-index on ethnicity labels. Prefer context, styling, setting, and travel cues.

## Location / Culture Randomization

Rotate concrete-feeling places and avoid always using Seoul/Tokyo/Korea/Japan.

Useful location families:

- Mediterranean coastal town: ferry dock, tiled hotel, seaside cafe, scooter street.
- Southeast Asian night market: plastic stools, humid rain, food stalls, motorbikes, convenience shop glow.
- European city break: train station lockers, hostel mirror, old elevator, cobblestone street, late tram.
- Latin American beach town: bus window, bright motel, seaside snack stand, hand-painted walls.
- North American road trip: motel ice machine, gas station, diner booth, car window, roadside vending.
- Middle Eastern city/resort: warm stone alley, rooftop cafe, hotel corridor, night market lights.
- African coastal city: beach promenade, minibus/taxi window, market awning, guesthouse courtyard.
- Generic international airport/transit: baggage claim, red-eye flight, shuttle bus, coin lockers.

## Batch-Level Rules

Hourly 2-image micro-run:

- If no new perturbation exists, at least one of the two images should rotate away from the most recent dominant region/style.
- Do not use the same city/culture cue in two consecutive hourly runs unless the user explicitly asked for focus.

Daily 10-image formal batch:

- Maximum 3 images should share the same regional/cultural setting.
- At least 4 images should be non-Korea/Japan-coded unless the current focus explicitly requires it.
- At least 2 images should use a different subject styling family from the previous daily batch.
- At least 2 images should test non-Asian city/travel contexts while preserving the core mechanics.

## Prompt Wording Rules

Prefer:

- "an attractive adult woman in ordinary travel layers"
- "a stylish adult traveler"
- "an adult couple on a weekend trip"
- "an adult friend group with one clear main subject"
- "Mediterranean coastal-town camera-roll photo"
- "European train-station end-of-trip snapshot"
- "Southeast Asian rainy night-market phone photo"

Avoid overusing:

- "adult Korean woman"
- "Seoul"
- "Korean/Japanese"
- "hanok"
- "convenience-store Seoul"
- "tiny hair clip" as a repeated identity anchor

## What Should Stay Stable

The project should still preserve:

- adult subjects
- tasteful non-explicit framing
- attractive but believable faces
- physically natural poses
- scene logic
- private camera-roll imperfection
- no readable text unless intentionally tested
- no direct copying of protected IP or platform screenshots

## Feedback Interpretation

If a new location/subject style gets low ratings, do not immediately reject the whole region. First diagnose:

- Was the scene logic weak?
- Was the subject not attractive enough?
- Was the prompt too generic?
- Was the cultural cue shallow or fake?
- Did the image lose the core camera-roll feeling?

Reject the mechanic only after separating "surface randomization failed" from "core idea failed."
