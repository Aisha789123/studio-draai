# Studio Draai

A one-page website for Studio Draai, a small ceramics studio in Amsterdam-Noord.
While you scroll, a lump of clay turns into a vase on a spinning wheel, in real-time 3D.
It gets glazed, goes into the kiln, and at the end you can shape your own.

Studio Draai is a fictional studio made for this project.

## Features

- **Scroll story** — the process section is pinned while you scroll, and the clay goes through six real steps: wedging, centering, opening, pulling, shaping and trimming.
- **Real-time 3D vase** — the pot is built from a handful of numbers (height, belly, neck, lip...) with a lathe, including the inside wall and small throwing lines.
- **Glazes** — five studio glazes, each with its own colour and shine. Picking one dips the pot: the new colour rises from the foot up.
- **Kiln** — the page goes dark, the temperature climbs to 1240 °C and the pot glows, then cools down to its finished glaze.
- **Collection rendered from code** — there are no photos. The six pieces are drawn by the same 3D code when the page loads.
- **Make yours** — sliders, glaze choice, "Surprise me", drag to turn the pot, and save it as a PNG.
- Workshops with a booking form, a visit section with a hand-drawn map, a newsletter form (front-end only).
- Works without WebGL (a drawn outline replaces the 3D) and respects "reduce motion".

## Tech

- Plain HTML, CSS and JavaScript (ES modules). No framework and no build step.
- [Three.js](https://threejs.org/) 0.170 for the 3D, loaded with an import map.
- [GSAP](https://gsap.com/) 3.12 with ScrollTrigger for the scroll animations.
- [Lenis](https://lenis.darkroom.engineering/) for smooth scrolling.
- Fonts: Zodiak and Switzer (Fontshare), IBM Plex Mono (Google Fonts).

## Run it locally

The page uses ES modules, so it needs to be served by a local web server (opening the file directly will not work).

- In VS Code: install the "Live Server" extension, right-click `index.html` and choose "Open with Live Server".
- Or in a terminal, inside this folder:

```
python -m http.server 5173
```

and open <http://localhost:5173>.

## Folder structure

```
index.html                  all sections and text of the page
css/base.css                colours, fonts, spacing, reset
css/layout.css              header, menu, buttons, footer, fixed layers
css/sections.css            styling per section
css/motion.css              animation start states and reduced-motion rules
js/main.js                  starts everything in the right order
js/scene/...                the 3D: stage, vase shape, vase mesh, glazes
js/story/...                one file per section or interaction
js/data/pieces.js           the six collection pieces
js/data/workshops.js        workshop dates and prices
js/utils/helpers.js         small shared helpers
assets/favicon.svg          the vase icon
```
