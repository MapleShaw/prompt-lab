# Prompt Lab Commercial Scene Taxonomy

This project should grow toward commercial AI-image use cases, not only visual-style clusters. The top layer is a business/application scene. Under each scene are categories, formats, mechanics, prompt variants, outputs, and feedback.

References checked on 2026-05-02: current AI-image tools and use-case pages commonly organize around advertising/marketing, ecommerce/product images, social content, posters/infographics, UI mockups, brand assets, anime/illustration, game/concept art, fashion, and industry-specific visuals.

## Pyramid Structure

```text
Prompt Lab
  -> Commercial Scene
     -> Category / Business Use
        -> Visual Format
           -> Mechanic
              -> Prompt Variant
                 -> Image Output
                    -> Feedback
```

## Top-Level Scene Principles

A top-level scene should be large enough to become a product/workflow lane:

- It maps to a real commercial use case or content market.
- It can contain many visual formats.
- It can develop its own feedback memory.
- It can eventually become a reusable template pack or automation workflow.

Things like CCTV, glass reflection, ticket stubs, stat bars, or doodles are not top-level scenes. They are visual formats or mechanics inside a scene.

Top-level Gallery filters should stay coarse and stable. When an image could fit multiple labels, choose the primary commercial use case and keep the rest as lower-level `categories`, `formats`, or `mechanics`.

Practical routing examples:

- Phone-like candid photos, street flash, event backstage candids, street-fashion shutter-drag tests, and everyday creator images go to `lifestyle-social-content`; use categories such as `street-fashion-motion-blur`, `event-backstage-candid`, or `creator-lifestyle`.
- App screenshots, dashboards, spatial/MR overlays, and product interface mockups go to `ui-product-mockup`.
- Sports technique storyboards, step-by-step teaching posters, and general explainers go to `education-knowledge-visual`.
- Product pages, shopping guides, SKU/detail posters, material/size/function comparison sheets, and apparel/detail-page layouts go to `ecommerce-product`.
- Hair, makeup, hairstyle, head-shape, beauty-analysis, lookbook, and styling-board visuals go to `fashion-beauty`.
- Magazine covers, article/page spreads, books/zines, and editorial typography-led layouts go to `editorial-publishing`.

Do not create or keep top-level scenes for temporary experiment names such as `flash-street-test`, `fashion-lifestyle`, `gym-lifestyle`, or `stylized-concept`; fold those into the durable scene plus categories.

## Current Top-Level Scenes

### 1. `lifestyle-social-content`

Status: `core`

Commercial use: social media posts, creator content, lifestyle campaign imagery, mood-led visual feeds, personal brand assets.

Current project fit: this is the current strongest lane.

Categories:

- `camera-roll-life`: realistic phone album, private memory, candid daily life.
- `travel-recap`: vacation grids, trip fragments, failed selfies, end-of-trip photos.
- `creator-lifestyle`: casual portraits, street/cafe/bookstore/market scenes.
- `social-carousel`: multi-image story posts, before/after, day recap.

Useful formats/mechanics:

- iPhone camera roll
- 4x4 or asymmetrical collage
- failed selfie
- night-market blur
- hotel mirror mess
- foreground glass/plastic/window
- subtle doodle or light AR overlay

Current winners:

- `2026-05-01-010-1`
- `2026-05-01-010-4`
- `2026-05-01-010-6`
- `2026-05-01-010-2`
- `2026-05-01-010-7`
- `2026-05-01-010-8`
- `2026-05-01-012-2`

### 2. `advertising-marketing`

Status: `planned`

Commercial use: campaign visuals, paid ads, launch banners, promotional creative, brand storytelling, A/B-tested ad variants.

Boundary note: use this scene when the output is primarily a campaign asset, ad creative, OOH poster, launch KV, or brand story image. If the image is a miniature retail world, product showroom, concept store, packaging/storefront mockup, or object-focused flat-lay, default to `ecommerce-product` even when it has strong brand appeal.

Categories:

- `campaign-key-visual`
- `performance-ad-creative`
- `brand-story-scene`
- `seasonal-promotion`
- `OOH-poster`

Useful formats/mechanics:

- headline-led image
- product/subject hero composition
- before/after comparison
- offer/sale badge
- brand color system
- clear CTA area
- multiple A/B variants

Avoid:

- generic AI ad gloss
- unreadable text
- brand inconsistency
- slop-ad feeling with no human specificity

### 3. `ecommerce-product`

Status: `planned`

Commercial use: product listing images, product lifestyle photos, SKU variations, background replacement, product ads, packaging previews.

Boundary note: include product-world retail concepts here, such as Q-version miniature brand concept stores, showroom/pop-up/storefront mockups, profession carry-kit flat-lays, and object-based commercial visuals. These may be shareable marketing formats, but the primary visual logic is still product/retail/ecommerce rather than campaign copy.

Categories:

- `product-hero`
- `lifestyle-product-shot`
- `flat-lay`
- `try-on-preview`
- `packaging-concept`
- `marketplace-thumbnail`
- `retail-world-mockup`
- `profession-carry-kit`

Useful formats/mechanics:

- clean product isolation
- brand-consistent background
- material texture fidelity
- size/use context
- multiple scene variants
- high-resolution zoom-friendly detail

Avoid:

- inaccurate product geometry
- invented logos/text
- misleading product features
- cluttered ecommerce thumbnails

### 4. `game-interactive`

Status: `experimental`

Commercial use: game concept art, character cards, UI mockups, store capsule art, gameplay scene mockups, live-ops event visuals.

Categories:

- `character-select-card`
- `playable-character-profile`
- `gameplay-screenshot-mock`
- `ability-skill-card`
- `summer-event-visual`
- `inventory-skin-selector`

Useful formats/mechanics from the user-provided game perturbation:

- playable character UI
- stat bars
- special move panel
- role/class label
- thumbnail portrait strip
- sports/action pose
- bold nameplate
- high-energy summer composition

Avoid:

- direct game/IP copying
- direct character-name copying
- over-indexing on a single costume or surface style
- plastic render look unless explicitly testing game screenshots
- letting this lane overwrite `lifestyle-social-content`

Suggested first test:

Only a light/medium `scene-scout`: a believable lifestyle/travel image repackaged as a fictional playable-character card, not a direct clone of any existing game or character.

### 5. `anime-ip-character`

Status: `planned`

Commercial use: anime-style character visuals, fan-style concept exploration, virtual influencer assets, IP moodboards, character merchandise concepts.

Categories:

- `character-portrait`
- `character-sheet`
- `fan-poster`
- `virtual-idol-asset`
- `sticker-emote`
- `merch-illustration`

Useful formats/mechanics:

- character sheet
- expression sheet
- outfit variants
- key visual poster
- collectible card
- sticker sheet

Avoid:

- direct copyrighted character replication unless the user explicitly asks for reference transformation within allowed bounds
- unsafe age ambiguity
- over-sexualized framing
- losing commercial polish/readability

### 6. `character-card`

Status: `experimental`

Commercial use: reusable identity-lock sheets for image/video generation, character bible pages, model/role consistency references, virtual influencer setup, game/anime/live-action scene transfer.

Boundary note: use this scene when the output is not the final scene itself, but a reusable character-control asset. A good character card should help later prompts preserve the same person/role across videos, posters, selfies, game UI, and scene variants.

Categories:

- `identity-lock-sheet`
- `three-view-turnaround`
- `expression-sheet`
- `gesture-sheet`
- `outfit-detail-sheet`
- `video-reference-prep`

Useful formats/mechanics:

- front/side/back turnaround
- facial expression grid
- hand pose and gesture strip
- outfit/accessory detail callouts
- short personality or style notes
- optional chibi expression row
- fictional faction/color/emblem system

Avoid:

- real country flags, national-team names, official sports/federation branding, or sensitive real-world political symbols
- celebrity likeness unless explicitly authorized
- inconsistent face/outfit across panels
- long unreadable generated text
- broken hands in gesture panels
- single pinup images that do not provide reusable reference value

### 7. `cultural-tourism`

Status: `planned`

Commercial use: travel destination posters, local tourism campaigns, city walk visuals, hotel/restaurant/place promotion, cultural festival campaigns.

Categories:

- `destination-poster`
- `citywalk-guide`
- `hotel-lifestyle`
- `festival-promotion`
- `local-food-visual`
- `souvenir-postcard`

Useful formats/mechanics:

- place-first hero image
- itinerary collage
- map/postcard/ticket motif
- local food/object detail
- weather/season atmosphere
- human-scale travel memory

Connection to current winners:

The `travel-recap` camera-roll direction can become a softer sub-lane for cultural-tourism, but tourism needs more place/product clarity than private camera-roll images.

### 7. `editorial-publishing`

Status: `planned`

Commercial use: magazine covers, article hero images, newsletter visuals, book covers, zine layouts, documentary/photo-essay packaging.

Categories:

- `magazine-cover`
- `article-hero`
- `book-cover`
- `photo-essay-spread`
- `zine-page`
- `interview-portrait`

Useful formats/mechanics:

- strong title area
- editorial hierarchy
- cover lines
- portrait plus typography
- documentary image sequence

Avoid:

- unreadable text
- decorative clutter
- layouts where the design overwhelms the core image

### 8. `ui-product-mockup`

Status: `planned`

Commercial use: app screenshots, dashboard mockups, landing-page visuals, feature graphics, product demos.

Categories:

- `app-screen`
- `dashboard`
- `landing-section`
- `feature-graphic`
- `device-mockup`
- `workflow-diagram`

Useful formats/mechanics:

- screenshot-grade interface
- clear hierarchy
- believable product state
- device frame
- data cards/charts
- before/after workflow

Avoid:

- fake unusable UI
- text hallucination
- visually impressive but incoherent dashboards

### 9. `fashion-beauty`

Status: `planned`

Commercial use: lookbooks, beauty campaigns, styling boards, try-on references, makeup/hair visuals.

Categories:

- `lookbook`
- `beauty-campaign`
- `makeup-closeup`
- `outfit-board`
- `try-on`
- `street-style`

Useful formats/mechanics:

- outfit clarity
- fabric/material texture
- pose naturalness
- multiple looks
- beauty detail

Avoid:

- awkward body mechanics
- over-smoothed skin
- objectifying composition
- generic influencer polish

### 10. `education-knowledge-visual`

Status: `planned`

Commercial use: explainer images, infographics, course visuals, diagrams, science/history/social knowledge cards.

Categories:

- `infographic`
- `explainer-card`
- `timeline`
- `diagram`
- `educational-poster`
- `comparison-visual`

Useful formats/mechanics:

- readable labels
- clear spatial logic
- information hierarchy
- icon systems
- before/after/step-by-step structure

Avoid:

- inaccurate diagrams
- unreadable text
- decorative complexity without clarity

## Where Old “Scenes” Moved

The previous scene labels are now lower-level formats/mechanics:

- `camera-roll-life` -> category inside `lifestyle-social-content`.
- `game-ui-character` -> category family inside `game-interactive`.
- `surveillance-analysis` -> visual format/mechanic, mostly under `ui-product-mockup`, `editorial-publishing`, or `lifestyle-social-content` depending on use; currently cooldown.
- `artifact-memory` -> visual format family used by `cultural-tourism`, `editorial-publishing`, and `lifestyle-social-content`.
- `editorial-social-graphics` -> split across `advertising-marketing`, `editorial-publishing`, and `lifestyle-social-content`.

## Classification Rules For New Inspirations

When the user drops a prompt, image, screenshot, or link:

1. Identify the top-level commercial scene.
2. Identify the business category/use case.
3. Identify the visual format.
4. Extract transferable mechanics that can help other scenes.
5. Extract scene-specific mechanics that should stay in this scene.
6. Mark anti-patterns and safety/commercial risks.
7. Choose initial weight:
   - `light`: far from current core but has useful structure.
   - `medium`: promising distinct scene.
   - `high`: user explicitly wants to push the scene, or it aligns with proven feedback.
8. Decide the test lane:
   - hourly 2-sample `scene-scout`
   - daily formal batch with 1-2 experimental slots
   - dedicated scene batch if user explicitly asks
   - archive only

## Cross-Scene Transfer

Some mechanics can travel between commercial scenes:

- `foreground-frame`: lifestyle, tourism, editorial, ecommerce.
- `thumbnail-strip`: travel recap, game character UI, contact sheets, product variant selectors.
- `stat/label panel`: game UI, ecommerce comparison, editorial info cards.
- `motion blur`: lifestyle, travel, game sports, nightlife ads.
- `doodle/overlay`: lifestyle, social, editorial, education.
- `artifact collage`: tourism, editorial, lifestyle, campaign storytelling.

Cross-scene transfer should be controlled. Do not let a new scene erase the active scene's taste memory.

## Automation Policy

Hourly runs can rotate scenes:

- 70-80% current core scene while the project is converging.
- 20-30% commercial scene scouting when no new perturbation is present.
- 50-70% new scene influence only when the user supplies a strong new perturbation.

Daily formal runs should mostly use scenes with proven gallery feedback, plus 1-2 controlled experimental slots unless the user asks to focus a specific commercial scene.
