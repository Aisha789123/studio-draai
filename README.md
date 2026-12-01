# Studio Draai

A one-page website for Studio Draai, a small ceramics studio in Amsterdam.
While you scroll, a lump of clay turns into a vase on a spinning wheel, in real-time 3D.
It gets glazed, goes into the kiln, and at the end you can shape your own.

Studio Draai is a concept studio made for this project. The whole page can be scrolled through in about 35 seconds.

## Sections

1. **Handmade ceramics from Amsterdam** — the hero, with the potter's wheel in 3D.
2. **How a vase is made** — the six steps on the wheel.
3. **Glazes** — the five studio glazes.
4. **The firing** — bisque firing, glaze firing and cooling.
5. **Collection** — six pieces with size, clay, glaze and price.
6. **Design your own vase** — shape a vase with sliders and save it as an image.
7. **Care and details** — food safe, dishwasher, oven and microwave, handmade.
8. **Workshops** — three workshops with dates, prices and free spots.
9. **Contact** — opening hours and a contact form.

## Features

- **Hero** — a heavy metal potter's wheel in a splash pan. After the loader the wheel spins up, a lump of wet clay drops onto it with a small squash, and a few drops of slip fly off.
- **Scroll story** — the process section is pinned for a short scroll, and the clay goes through six real steps: wedging, centering, opening, pulling, shaping and trimming. The clay looks wet and shiny on the wheel and turns matte after trimming.
- **Real-time 3D vase** — the pot is built from a handful of numbers (height, belly, neck, lip...) with a lathe, including the inside wall and small throwing lines.
- **Glazes** — five studio glazes, each with its own colour and shine. Picking one dips the pot: the new colour rises from the foot up.
- **The firing** — a dark section that rises like a curtain, with the kiln temperature counting up. The pot glows in real kiln colours (dark red, cherry red, orange, almost white-yellow at 1240 °C), with a flickering warm glow, a few rising embers and a little heat shimmer. After cooling, a soft light sweep reveals the glossy glaze.
- **Collection rendered from code** — there are no photos. The six pieces are drawn by the same 3D code while the page loads, in a dense editorial grid. With a mouse, the pot in a card turns while you hover over it; clicking opens a side panel with the piece turning in 3D.
- **Design your own vase** — sliders, glaze choice, "Random shape", drag to turn the pot, and save it as a PNG. The view always fits the pot, which stands on a small turntable base.
- **Care and details** — four short notes on using and washing the pieces.
- Workshops with a booking form, a contact section with opening hours and a contact form, and a newsletter form (front-end only: nothing is sent).
- Works without WebGL (a drawn outline replaces the 3D) and respects "reduce motion" (no pinning, no flicker, no embers, finished pots).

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
index.html                     all sections and text of the page
README.md                      this file
.nojekyll                      tells GitHub Pages to serve the files as they are

css/base.css                   colours, fonts, sizes, spacing, reset
css/layout.css                 fixed layers (canvas, grain, cursor, loader), header, menu, buttons, footer
css/sections.css               styling per section, from hero to contact, plus phone and tablet rules
css/motion.css                 start states for animations and the reduced-motion rules

js/main.js                     starts everything in the right order and decides what the pot looks like per section
js/scene/stage.js              Three.js renderer, camera, lights, floor, wheel, intro; moves the pot to each section
js/scene/vase-shape.js         the maths: from a few numbers to the profile of a pot (and an SVG outline)
js/scene/vase.js               the 3D pot: mesh, material, glaze dip, speckles, wet clay, kiln glow
js/scene/glazes.js             the five glazes (code, name, colour, shine)
js/scene/kiln-fire.js          kiln colours by temperature, flicker, embers and heat shimmer
js/scene/piece-viewer.js       a small second renderer for collection pictures, the side panel and Save image

js/story/loader.js             loading screen with the 000 to 100 counter
js/story/header.js             header that hides on scroll, turns light over dark sections, and the mobile menu
js/story/process.js            the pinned scroll story: six steps from lump to pot
js/story/glazes-section.js     the glaze swatches, by scroll or by click
js/story/kiln.js               the firing section: temperature, timeline, the dark curtain and its glow
js/story/collection.js         the collection grid, hover turning and the side panel
js/story/make-yours.js         sliders, glaze choice, name, Random shape, Save image, drag to turn
js/story/workshops-section.js  workshop list and booking form
js/story/newsletter.js         the sign-up form in the footer
js/story/contact.js            the contact form in the Contact section
js/story/reveals.js            headline, block and line animations on scroll
js/story/cursor.js             small custom cursor and magnetic buttons

js/data/pieces.js              the six collection pieces, including their shape numbers
js/data/workshops.js           workshop dates, prices and free spots

js/utils/helpers.js            small shared helpers (clamp, lerp, isMobileScreen, prefersReducedMotion...)
js/utils/split-text.js         cuts headlines into words for the line-by-line reveal

assets/favicon.svg             the vase icon
```

## Good to know

- The collection pictures are not photos: change the shape numbers or the glaze of a piece in `js/data/pieces.js` and its picture changes too.
- With "reduce motion" switched on in the system settings, there is no smooth scrolling and no pinning, and the vase is shown finished and still.
- Without WebGL, every 3D view is replaced by a drawn outline made from the same shape numbers.

Website by Aisha.
