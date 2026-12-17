---
version: 1
slug: "src-app-vue"
primary_target: "src/App.vue"
related_targets: ["src/components/shell/AppShell.vue"]
---

# Surface brief — Map shell (Phase 1)

Mode: Operate. Build path: code-led (Operate surface). Direction pinned by the user's brief and approved DESIGN.md (Barlow, ivory 3D city, colour reserved for railway lines, Apple Maps × rail signage × Git Graph); no concept roll.

Audience and job: commuters on phones (fast lookup, 2D, one hand) and explorers/reviewers on desktop (3D city, network exploration). Phase 1 proves the cartographic stage and the shell; railway data is pending the official GTFS and must not be invented.

## Direction contract

THESIS: The city is a quiet ivory model and the interface is rail signage laid along its edges; the map owns the screen. Refuses the dashboard: no card grids, no stat tiles, no floating glass.

OWN-WORLD: Warm paper ground #F3F0E8, ivory extrusions lit from the south-west, desaturated Mediterranean, soft greens. One light theme only: the system colour preference changes nothing. UI: solid paper panels with 1px rules, ink as the only interaction accent, Barlow with condensed signage labels, square-ish 4–6px radii, line badges as enamel plates. Colour belongs to railway lines only.

STORY: Visitor sees Valencia as a crafted 3D model, understands this is a precise network tool (legend of the rail grammar, data status stated plainly), and can zoom out to the whole metropolitan area.

FIRST VIEWPORT: Desktop: 52px header (mark, search, Mapa/Planificar/Futuro, locale, info); 320px left panel attached to the left edge (network grammar legend + honest pending-data state), map full-bleed beneath with camera padding; 3D view pitched ~50° over Ciutat Vella toward the Turia gardens and port; camera controls stacked bottom-right; attribution line bottom. Mobile: compact header, 2D map, bottom sheet peeking.

FORM: pinned by user (concept render + DESIGN.md); no concept roll.

Signature interaction: the 2D⇄3D transition — a single eased camera move (pitch and buildings rising together over ~700ms: extrusions stay solid so the tilt raises them, and entering from far out they grow from the ground through the zoom-interpolated height; no per-frame paint rewrites, which would force tile re-layout), instant under reduced motion. Motion grammar: exponential ease-out, panels slide on transform only, sheet tracks the finger 1:1.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Revision 17/12/2026 — visual refinement and navigation

Refinement, not redesign: white architectural model, real geometry, dimmed context and animated chevrons stay.

- Lines: one continuous ribbon each; metro thick, tram thinner, both solid. Dashes mean approximate or future.
- Interchanges: white capsule, heavy ink outline, one dot per line on its own lane. Shared stations get the slim version.
- Panel: lines in two groups (Metro, Tranvía) with one heading each; the line view has no destinations list.
- Stations answer from symbol, name, panel row and itinerary row, always before the line beneath.
- Itinerary: the direction is a platform sign (line, mode, arrow, destination) and the heaviest element of each ride; then next stop, alternatives apart, and where to get off. Never platforms, sides or exits.

## Unresolved

Concept render referenced by the user was not received; reconcile when provided.
