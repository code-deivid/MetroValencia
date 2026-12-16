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

OWN-WORLD: Warm paper ground #F3F0E8, ivory extrusions lit from the south-west, desaturated Mediterranean, soft greens; dark theme is its own night cartography (graphite ground, slate water, lamplit-warm building tops), not inverted panels. UI: solid paper panels with 1px rules, ink as the only interaction accent, Barlow with condensed signage labels, square-ish 4–6px radii, line badges as enamel plates. Colour belongs to railway lines only.

STORY: Visitor sees Valencia as a crafted 3D model, understands this is a precise network tool (legend of the rail grammar, data status stated plainly), and can zoom out to the whole metropolitan area.

FIRST VIEWPORT: Desktop: 52px header (mark, search, Mapa/Planificar/Futuro, locale, theme, info); 320px left panel attached to the left edge (network grammar legend + honest pending-data state), map full-bleed beneath with camera padding; 3D view pitched ~50° over Ciutat Vella toward the Turia gardens and port; camera controls stacked bottom-right; attribution line bottom. Mobile: compact header, 2D map, bottom sheet peeking.

FORM: pinned by user (concept render + DESIGN.md); no concept roll.

Signature interaction: the 2D⇄3D transition — a single eased camera move (pitch and buildings rising together over ~700ms: extrusions stay solid so the tilt raises them, and entering from far out they grow from the ground through the zoom-interpolated height; no per-frame paint rewrites, which would force tile re-layout), instant under reduced motion. Motion grammar: exponential ease-out, panels slide on transform only, sheet tracks the finger 1:1.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Unresolved

Concept render referenced by the user was not received; reconcile when provided.
