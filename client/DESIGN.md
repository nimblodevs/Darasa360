---
name: Darasa360
description: A calm, clear interface for school operations.
colors:
  forest: "#146343"
  forest-dark: "#0e4d33"
  on-forest: "#ffffff"
  mint: "#e4f2ea"
  mint-strong: "#a7d7bc"
  cinnabar: "#c24b34"
  page: "#f4f7f5"
  surface: "#ffffff"
  soft: "#ecf2ee"
  sidebar: "#0f3325"
  ink: "#141d19"
  muted: "#526059"
  line: "#d4dfd8"
  line-strong: "#bccbc2"
  dark-page: "#0d1311"
  dark-surface: "#151d1a"
  dark-sidebar: "#101715"
  dark-ink: "#e7ecea"
typography:
  title:
    fontFamily: "Outfit, ui-sans-serif, system-ui, sans-serif"
    fontSize: "28px"
    fontWeight: 700
    lineHeight: 1.2
  body:
    fontFamily: "Outfit, ui-sans-serif, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Outfit, ui-sans-serif, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 500
rounded:
  sm: "6px"
  md: "8px"
  lg: "10px"
  xl: "14px"
spacing:
  sm: "8px"
  md: "16px"
  lg: "24px"
components:
  button-primary:
    backgroundColor: "{colors.forest}"
    textColor: "{colors.on-forest}"
    rounded: "{rounded.md}"
    height: "36px"
    padding: "8px 16px"
  button-primary-hover:
    backgroundColor: "{colors.forest-dark}"
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.xl}"
    padding: "24px"
---

# Design System: Darasa360

## Overview

**Creative North Star: "The Calm School Operations Room"**

Darasa360 presents school operations as calm, structured work. Its interface
balances a deep forest navigation shell with a pale green-gray canvas and
clear white work surfaces. The mood is calm, precise, and quietly capable:
professional without feeling severe, and warm without sacrificing scanability.

Controls stay compact and familiar. Information is grouped by task, with
semantic status colors and direct language helping staff move through school,
student, and finance records without visual noise.

**Key Characteristics:**
- Calm, precise, and quietly capable.
- Deep forest framing with soft mint selection and restrained cinnabar accents.
- Compact, task-focused administrative surfaces.

## Colors

The light palette pairs deep forest green with a restrained mint accent, soft
green-gray neutrals, and cinnabar for purposeful emphasis. Dark mode shifts the
canvas and surfaces to near-black greens while preserving readable semantic
contrast.

### Primary
- **Deep Forest** (`#146343`): Primary actions, active links, and key selection.
- **Forest Shade** (`#0e4d33`): Darker hover and pressed states.
- **Soft Mint** (`#e4f2ea`): Quiet selection and hover surfaces.
- **Mint Green** (`#a7d7bc`): Stronger selection and sidebar accent.

### Secondary
- **Restrained Cinnabar** (`#c24b34`): Purposeful warm accent; use sparingly.

### Neutral
- **Pale Green-Gray Canvas** (`#f4f7f5`): Main light-mode page background.
- **White Work Surface** (`#ffffff`): Cards and primary content surfaces.
- **Soft Green-Gray** (`#ecf2ee`): Secondary surfaces.
- **Deep Sidebar Forest** (`#0f3325`): Persistent navigation background.
- **Ink** (`#141d19`): Primary light-mode text.
- **Muted Green-Gray** (`#526059`): Secondary text.
- **Soft Line** (`#d4dfd8`): Borders and dividers.
- **Strong Line** (`#bccbc2`): Higher-contrast borders and input edges.
- **Dark Canvas** (`#0d1311`): Main dark-mode background.
- **Dark Surface** (`#151d1a`): Dark-mode cards and popovers.
- **Dark Ink** (`#e7ecea`): Primary dark-mode text.

### Named Rules
**The Forest Frame Rule.** Keep forest tones concentrated in navigation and
primary actions; let the neutral canvas carry most workspace content.

**The Semantic Status Rule.** Use the established success, warning, info, and
error tokens consistently, and pair color with clear text labels.

## Typography

**Display Font:** Outfit (with `ui-sans-serif, system-ui, sans-serif`)
**Body Font:** Outfit (with `ui-sans-serif, system-ui, sans-serif`)

**Character:** Outfit keeps operational content contemporary and approachable.
Weight and size establish hierarchy; compact labels support fast scanning.

### Hierarchy
- **Title** (700, 24–28px, tight line-height): Page titles and major headings.
- **Section** (600, 16–18px): Work-area titles and section headings.
- **Body** (400, 14px, relaxed line-height): Descriptions, table content, and
  supporting instructions.
- **Label** (500, 12–14px): Form labels, compact metadata, and table headings.

### Named Rules
**The Clear Label Rule.** Keep labels short and task-specific; reserve uppercase
tracking for compact table headers and metadata.

## Layout

The application uses a persistent navigation rail beside a flexible workspace,
with a compact top bar and page content on a pale neutral canvas. Page headers
align the title and supporting actions, then separate the work area with a
quiet border. Use a consistent spacing rhythm based on compact 8px steps and
comfortable 16px and 24px group spacing.

At narrower widths, navigation collapses and content stacks into a single
column. Tables and dense records may scroll horizontally rather than compress
their labels into unreadable widths.

## Elevation & Depth

Depth is mostly flat and layered: background tone, white surfaces, and thin
borders do most of the work. Small, soft shadows distinguish standard cards and
controls without making the interface feel elevated or ornamental.

### Named Rules
**The Flat and Layered Rule.** Prefer tonal surfaces and borders; reserve
stronger shadows for components whose interaction or hierarchy needs them.

## Shapes

The form language uses restrained rounded corners: controls are generally
8px, small surfaces 6–10px, and larger cards 14px. Borders are full and subtle.
Pills are reserved for compact status or selection treatments rather than used
as the default shape for every control.

## Components

### Buttons
- **Shape:** Compact, medium-rounded controls (8px).
- **Primary:** Forest green with white text; 36px default height.
- **Hover / Focus:** Use darker forest for hover. A focus ring must achieve at
  least 3:1 contrast against the adjacent surface. Use Deep Forest (`#146343`)
  on light surfaces, including white cards; use Mint Green (`#a7d7bc`) on dark
  surfaces. Mint alone is not sufficient on white surfaces.
- **Secondary / Outline:** Neutral surfaces or transparent backgrounds with a
  full border; keep text and icon alignment consistent.

### Cards / Containers
- **Corner Style:** 14px for standard cards.
- **Background:** White in light mode and dark surface in dark mode.
- **Shadow Strategy:** Small, soft shadow with a full subtle border.
- **Internal Padding:** Commonly 16px or 24px, adjusted for density.

### Inputs / Fields
- **Style:** Full-width, compact fields with a subtle border and transparent
  background.
- **Focus:** Border shift with a visible 3px focus ring.
- **Error / Disabled:** Use semantic error tokens or reduced emphasis while
  preserving readable labels.

### Navigation
- **Style:** Deep forest sidebar with light text, grouped labels, and mint
  selection states. At mobile widths the sidebar becomes a collapsible
  navigation surface.

## Do's and Don'ts

### Do:
- **Do** use semantic color tokens for actions, status, focus, and errors.
- **Do** keep data-dense school workflows calm, scannable, and clearly grouped.
- **Do** preserve visible keyboard focus and readable text on tinted surfaces.

### Don't:
- **Don't** use the forest or cinnabar accents as decoration across large
  workspace areas.
- **Don't** communicate a status with color alone.
- **Don't** hide the current task or active navigation state inside unlabeled
  iconography.
