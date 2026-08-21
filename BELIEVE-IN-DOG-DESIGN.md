# Believe in Dog–Inspired Design System

> A reusable design specification for a professional dog-training, canine academy, boarding, daycare, or behavior-consulting website. Inspired by the visual and content system of [Believe in Dog](https://believeindog.com/) and its designer's published [website case study](https://www.jessicamiller.work/blog/believe-in-dog).
>
> This document captures design principles and reusable patterns. It should not copy Believe in Dog's name, logo, written copy, illustrations, photographs, or proprietary brand assets.

## 1. Creative Direction

### Concept: Zen Pop Canine Academy

The experience should feel calm enough to communicate safety and behavioral expertise, but colorful enough to communicate joy, personality, and life with dogs.

The defining tension is:

- **Serene:** generous space, botanical motifs, refined serif headlines, soft backgrounds.
- **Joyful:** vivid color blocks, candid dog photography, playful microcopy, unexpected graphic details.
- **Professional:** certifications, trainer credentials, specific programs, clear process, strong testimonials.
- **Human:** relationship-led language instead of institutional or dominance-based language.

The memorable visual signature is a large editorial serif headline paired with colorful dog portraits, subtle lotus/leaf line art, and a bright rounded call-to-action.

## 2. Brand Personality

- Compassionate, never sentimental
- Expert, never clinical
- Playful, never childish
- Premium, never exclusive or cold
- Confident, never aggressive
- Calm, never visually empty

### Voice examples

Prefer:

- “Build a calmer life together.”
- “Training that strengthens your bond.”
- “Small steps. Lasting change.”
- “Find the right program for your dog.”
- “Real support for real-life behavior.”

Avoid:

- “Fix your bad dog.”
- “Guaranteed total obedience.”
- Fear-based urgency
- Dominance, alpha, punishment, or militaristic language unless that is genuinely the business's disclosed methodology
- Cute dog puns in every heading

## 3. Color System

The source brand uses a broad, vibrant palette rather than relying on one corporate color. The values below are implementation-ready adaptations, not claimed source-code extractions.

```css
:root {
  --color-ink: #171717;
  --color-canvas: #fffdf7;
  --color-paper: #ffffff;

  --color-blue: #4f63d8;
  --color-blue-dark: #35439b;
  --color-blue-soft: #e9edff;

  --color-coral: #ef6c62;
  --color-coral-soft: #ffe5df;

  --color-yellow: #f1c84b;
  --color-yellow-soft: #fff3bf;

  --color-sage: #b9d6b2;
  --color-sage-soft: #edf5e9;

  --color-lilac: #c4a5d9;
  --color-lilac-soft: #f2e9f8;

  --color-muted: #66645f;
  --color-border: #dcd9d0;
  --color-success: #397d51;
  --color-error: #b6453d;
}
```

### Color roles

| Role | Token | Usage |
|---|---|---|
| Page canvas | `canvas` | Main background and quiet sections |
| Primary ink | `ink` | Headlines, navigation, body copy |
| Main action | `blue` | Primary buttons and high-priority links |
| Warm action | `coral` | Campaign CTAs, highlights, selected cards |
| Optimism | `yellow` | Puppy content, badges, small accents |
| Calm | `sage` | Behavior, trust, philosophy, facility sections |
| Imagination | `lilac` | Testimonials, community, reactive-dog support |

### Color discipline

- Use black or near-black for most text.
- Give each major section one dominant background color.
- Use only one saturated color inside a section, plus ink and white.
- Rotate soft color surfaces to create page rhythm.
- Never use rainbow gradients.
- Never place long body copy on saturated yellow.
- Maintain WCAG AA contrast for all functional text.

## 4. Typography

The designer identifies **Prata** as the source site's heading typeface. Use it for emotional and editorial moments, not for dense interface text.

```css
--font-display: "Prata", Georgia, serif;
--font-body: "DM Sans", "Avenir Next", sans-serif;
```

Suggested free implementation:

```tsx
import { Prata, DM_Sans } from "next/font/google";
```

### Type scale

| Token | Desktop | Mobile | Weight | Line height | Usage |
|---|---:|---:|---:|---:|---|
| Display XL | 76px | 48px | 400 | 0.98 | Homepage hero |
| Display L | 56px | 40px | 400 | 1.02 | Major section headlines |
| Heading L | 38px | 32px | 400 | 1.08 | Service headings |
| Heading M | 26px | 24px | 400/700 | 1.18 | Cards and testimonials |
| Body L | 20px | 18px | 400 | 1.65 | Lead copy |
| Body | 16px | 16px | 400 | 1.7 | Default copy |
| Label | 13px | 12px | 700 | 1.2 | Eyebrows, navigation, metadata |

### Typography rules

- Display headlines use sentence case or intentional lowercase.
- Prata remains regular weight; do not artificially bold it.
- Body copy should stay between 45 and 68 characters per line.
- Eyebrows use uppercase, `0.12em–0.18em` tracking, and bold sans-serif.
- Use short paragraphs and clear subheadings. The source redesign specifically replaced heavy text blocks with concise, scannable content.

## 5. Shape and Spacing

### Radius system

```css
--radius-card: 24px;
--radius-image: 20px;
--radius-button: 9999px;
--radius-badge: 9999px;
--radius-small: 12px;
```

### Spacing system

Use an 8px base unit:

```text
4, 8, 12, 16, 24, 32, 40, 48, 64, 80, 112, 144
```

- Maximum container: `1240px`
- Standard section padding: `112px 32px`
- Mobile section padding: `72px 20px`
- Card padding: `32–40px`
- Navigation height: `76–88px`
- Grid gaps: `20–32px`

## 6. Photography Direction

Professional photography is a primary design material, not decoration.

### Required image library

- Expressive dog portraits against colored backgrounds
- Dogs actively training with people
- Trainer-and-owner interaction
- Facility interior and outdoor areas
- Before/after emotional transformation moments
- Staff portraits with dogs
- Detail shots: hands, leads, enrichment tools, paws, toys

### Treatment

- Use tight, confident crops.
- Keep eyes visible when possible.
- Alternate documentary images with studio-like colored portraits.
- Use natural light and real environments.
- Favor images showing connection, confidence, and movement.
- Apply `object-fit: cover` and avoid tiny images floating inside cards.
- Use botanical or abstract brand patterns beside photographs, not over faces.

### Do not use

- Generic stock images of dogs wearing headsets or shaking hands
- Aggressive imagery as a default representation of reactive dogs
- Before/after sliders that shame owners or animals
- Heavy color filters that make fur tones unnatural

## 7. Graphic Language

Use custom or licensed line-art motifs inspired by:

- Lotus petals
- Leaves
- Gentle radiating lines
- Abstract dog silhouettes
- Organic blobs
- Small stars or spark marks

Motifs should appear at `4–12%` opacity as section atmosphere. They should never reduce readability or impersonate Believe in Dog's exact lotus artwork.

## 8. Page Architecture

### Recommended homepage sequence

1. Announcement or credibility strip
2. Navigation
3. Emotional hero with dog photography
4. Values word ribbon
5. “More than training” positioning
6. Media, award, or expert credibility feature
7. Simple three-step process
8. Service finder/cards
9. Training philosophy
10. Transformation testimonials
11. Three reasons to choose the academy
12. Award or facility feature
13. Certification logo row
14. Social gallery
15. Contact CTA
16. Multi-column footer

This sequence moves from emotion → explanation → services → proof → conversion.

## 9. Components

### Navigation

- Cream or white background
- Logo left
- Services and resources grouped in simple dropdowns
- Primary “Start training” pill on the right
- Mobile menu uses a full-height warm canvas
- Navigation labels use bold sans-serif at 13–15px

### Hero

- Editorial serif headline
- One concise benefit paragraph
- One dominant CTA and optional text link
- Large dog/facility photography
- Botanical line art behind or beside content
- Optional credibility eyebrow above headline

Example structure:

```tsx
<Hero
  eyebrow="Positive dog training in [Location]"
  title="A calmer life starts with understanding."
  body="Practical, relationship-led training for puppies, family dogs, and complex behavior."
  primaryAction="Find your program"
  secondaryAction="Meet the trainers"
/>
```

### Value ribbon

A full-width strip of five short brand values separated by organic marks:

```text
KINDNESS · CONNECTION · CONFIDENCE · UNDERSTANDING · JOY
```

Use mixed serif and sans-serif styles sparingly to give it an editorial rhythm.

### Three-step process

- Three equal columns on desktop
- Each step has a small number or icon, short heading, and one sentence
- One central decorative pattern or image may break the grid
- Mobile becomes a vertical sequence

Recommended steps:

1. Tell us about your dog
2. Choose a tailored program
3. Practice life together

### Service cards

Each service card contains:

- Age or need eyebrow
- Expressive dog photograph
- Program title
- One-sentence outcome
- Three included offerings
- Action link
- Unique soft color surface

Recommended services:

- Puppy foundations
- Adolescent and adult obedience
- Reactive behavior support
- Private coaching
- Board and train, if offered

Avoid pricing-table aesthetics on the homepage. Introduce outcomes first, then details.

### Philosophy split section

- 50/50 copy and photography
- Calm sage, cream, or lilac background
- Strong value statement such as “Training with trust, not fear”
- Short explanation of methodology
- Link to detailed philosophy page

### Testimonial stories

- Prioritize transformation stories over isolated star ratings
- Pair each quote with the dog's image and both names
- Use a horizontal carousel only if keyboard and swipe accessible
- Show one substantial quote at a time on mobile
- Optional “before / now” structure inside the quote

### Trust and certification row

- Use monochrome or naturally colored certification logos
- Provide accessible organization names
- Include media features, professional memberships, awards, and trainer credentials
- Keep the visual treatment quiet; credibility should not become logo clutter

### Primary button

```css
.button-primary {
  min-height: 48px;
  padding: 0 26px;
  border-radius: 9999px;
  background: var(--color-blue);
  color: white;
  font: 700 14px/1 var(--font-body);
  letter-spacing: 0.04em;
  text-transform: uppercase;
}
```

Hover: darken the background and translate upward by `1–2px`. Focus: visible 4px soft ring. Never remove the focus outline without replacement.

### Contact CTA

- Saturated color band near the footer
- Large serif question
- Direct email/phone or booking action
- Minimal form fields on the homepage
- Friendly microcopy explaining what happens next

## 10. Motion

Motion should feel gentle and organic:

- Hero copy fades up over `500–700ms`
- Botanical motifs drift or rotate by no more than `2–4deg`
- Cards rise `3px` on hover
- Photos scale to `1.03` inside clipped containers
- Value words may move in a slow marquee, with reduced-motion fallback
- Section reveals should not delay access to content

Always support `prefers-reduced-motion`.

## 11. Responsive Behavior

### Desktop

- Alternating asymmetric split sections
- Three-column service grids
- Oversized headlines balanced by photography
- Decorative motifs can break the container edge

### Tablet

- Two-column cards
- Reduced display scale
- Keep split sections if copy remains readable

### Mobile

- Single-column flow
- Hero image may appear above or below copy depending on emotional priority
- Full-width buttons where conversion benefits
- 20px side margins
- Decorative elements move behind empty space or disappear
- Navigation becomes a clear full-screen menu
- Never reduce body text below 16px

## 12. Accessibility

- Maintain WCAG AA contrast.
- Provide descriptive alt text for meaningful dog/trainer images.
- Decorative botanical graphics use empty alt text.
- Do not encode service category using color alone.
- Pause carousels and marquees on hover/focus.
- Ensure every dropdown and carousel works by keyboard.
- Use visible focus rings.
- Keep tap targets at least `44×44px`.
- Explain training methodology plainly; avoid ambiguous claims.

## 13. Content Requirements

Before implementation, collect:

- Business name, logo, location, and service area
- Training philosophy and tools used/not used
- Trainer biographies and certifications
- Puppy, adult, reactive, private, and residential programs
- Booking or assessment process
- Real client transformation stories
- Professional dog and facility photography
- Awards, media coverage, association memberships
- Contact information and preferred conversion action
- Policies and safety requirements

## 14. Do and Don't

### Do

- Let photography communicate real care and competence.
- Use Prata selectively for calm editorial authority.
- Alternate soft and saturated section colors.
- Keep copy concise and emotionally intelligent.
- Make the next step obvious on every service page.
- Lead with outcomes and relationships before technical training details.

### Don't

- Copy Believe in Dog's logo, lotus mark, wording, or photo assets.
- Turn every card into the same white rectangle.
- Use generic blue gradients or glassmorphism.
- Add paw prints to every empty space.
- Mix multiple novelty fonts.
- Hide methodology, pricing expectations, or trainer credentials.
- Use playful styling for serious behavioral-support content.

## 15. Adaptation Formula

For a new dog-training brand, preserve this formula:

```text
Calm editorial typography
+ vivid but disciplined color
+ authentic dog photography
+ organic line-art atmosphere
+ concise service architecture
+ visible professional credibility
+ one clear booking path
= professional, warm canine academy
```

Change the exact colors, motifs, photography, voice, logo, and service structure to make the result original to the new business.

## 16. Source Notes

Observed and verified from the public website and designer case study:

- The brand aims for a colorful, calm, “zen-like” atmosphere.
- Prata is the selected heading font.
- The palette was derived from the business's vibrant logo.
- Floral-inspired background icons reinforce the zen direction.
- Professional dog and facility photography is a core visual asset.
- Copy was deliberately reorganized into concise headings and paragraphs.
- The homepage uses a three-step process, age/need-based service cards, philosophy, transformation testimonials, awards, memberships, social content, and contact information.

Implementation values such as exact hex colors, pixel sizes, and radii in this document are intentionally adaptable approximations rather than a claim of access to proprietary source tokens.
