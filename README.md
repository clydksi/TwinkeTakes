# TwinkleTakes

*Capture a Little Christmas Magic.*

A small, hand-drawn Christmas **photo booth** that runs entirely in the visitor's browser.

1. **Home**: pick a frame (Snowy Night, Gingerbread, Merry & Bright, Candy Cane, Winter Forest, Northern Lights, and the Filipino frames Parol, Simbang Gabi and Noche Buena) and a layout (1, 2, 3, 4 or 6 photos, including side-by-side, one big + two small, and one tall + two small), then tap **Select**.
2. **Menu**: choose **Take photos** (camera) or **Upload photos** (from the gallery).
3. **Studio**: press **Capture**, tap the photo, or press Space (hands-free for groups). A countdown (3, 5 or 10 seconds) takes the photos in a row. Visitors can zoom (slider or pinch), switch cameras, choose whether photos are mirrored, and turn on countdown beeps.
4. **Decorate**: pick a beauty level (Off, Light, Medium, Strong: smooths and brightens skin, also live in the camera), a filter (B&W, Film, Glow, Winter), add stickers, including a speech bubble with your own words, a Maligayang Pasko banner, a parol, a snow globe and a bell (drag to move, pinch or +/− to resize, rotate, remove), write a short message, or tap a photo to retake just that one.
5. **Result**: **Download** or **Share** the strip, save a **Story size** (9:16) version for Instagram and Facebook Stories, make a boomerang **GIF**, or go back and **Edit**.

- No build step, no frameworks and no dependencies: plain HTML, CSS and JavaScript.
- No backend and no database. Photos never leave the visitor's device.

## Run it locally

```powershell
python -m http.server 5173
```

Then open http://localhost:5173. The camera only works on `localhost` or on an `https://` site.

## Before you go live: replace the placeholders

Search the project for `PLACEHOLDER` to find every spot.

| What | Where |
| --- | --- |
| Text printed on every strip | `js/booth.js`: `CONFIG` at the top |
| Domain, canonical URL, share image | `index.html` `<head>`, plus `robots.txt` and `sitemap.xml` |
| Share preview image | Add `assets/og-image.jpg` (1200×630), then uncomment the `og:image` tags |

## Frames

Frames are drawn in code (no image files) in `js/booth.js`, in the `THEMES` list. Each theme has:

- `name` and `sign` (the text on the booth and menu),
- `booth` colours for the illustration on the home page,
- `bg`, `mat`, `front` and `over` functions that draw the background, the photo borders, the decorations on top of each photo and the extras (snow, lights, gifts).

To add a frame, copy one entry and change its colours and decorations. Draw decorations relative to the slot rectangle `r` they receive, so they fit every layout.

Layouts live in `LAYOUTS` at the top of `js/booth.js`. Every layout uses the same 1080×1350 strip, so any frame works with any layout. A slot is `{ x, y, w, h }`; keep the top slot at `y: 150` (room for the snowman) and the bottom of the last slot at `1230` (room for the credit line).

## Privacy and the camera

- The camera starts only on the **Take photos** page. It stops after the second photo, when the visitor leaves the page or switches tabs.
- Photos are composed on a `<canvas>` and saved as a JPEG on the device. Nothing is uploaded.
- On iPhone, **Share → Save Image** puts the strip straight into Photos. The page shows this hint on iOS.
- **Vercel Web Analytics** counts anonymous page visits (no cookies). It never sees photos. It works only when the site is deployed on Vercel with Analytics turned on in the project; locally the script is simply missing, which is harmless.
- The Instagram, Facebook and TikTok in-app browsers often block the camera, so the menu shows a hint to open the page in the normal browser. At the booth, use a **QR code** sign: QR codes open the phone's normal browser.

## Hosting (free options)

Any static host works and gives you HTTPS, which the camera needs:

- **Netlify** or **Cloudflare Pages**: drag-and-drop the folder or connect a Git repo.
- **GitHub Pages**: push the repo, then turn on Pages in the repository settings.

## Licensing

- The **Gaegu** font comes from Google Fonts under the SIL Open Font License.
- The **code** is MIT-licensed (see `LICENSE`). The **TwinkleTakes** name, logo and content belong to their owner and are **not** covered by the MIT license.

## Accessibility

- Motion (snow, floating decorations, twinkling lights) turns off when **Reduce motion** is enabled.
- Every control works with the keyboard. On the home page, ← and → switch frames.
- Status messages and the countdown are announced to screen readers.

## Project structure

```
index.html        markup for all four screens, SEO meta
css/styles.css    all styles
js/booth.js       artwork: frames, layouts, stickers, filters and the strip renderer
js/app.js         screens, camera, countdown, upload, decorating, download and share
js/gif.js         small animated-GIF encoder (no libraries)
js/snow.js        gentle page snowfall
assets/           favicon
```
