# Christmas Wonderland: booth website

A festive, single-page website for a Christmas market booth. It includes animated snow, twinkling lights, ornaments you can ring, a gift station, a gallery and a **free Christmas photo booth** that runs entirely on the visitor's phone.

- No build step, no frameworks and no dependencies: plain HTML, CSS and JavaScript.
- No backend and no database. Nothing a visitor does is uploaded or stored.
- Music is synthesised in the browser from a public-domain melody, so there are no audio files to license. It never autoplays.

## Run it locally

```powershell
python -m http.server 5173
```

Then open http://localhost:5173. The camera only works on `localhost` or on an `https://` site.

## Before you go live: replace the placeholders

Search the project for `PLACEHOLDER` to find every spot.

| What | Where |
| --- | --- |
| Market name and season dates | `index.html`: hero eyebrow, JSON-LD block in `<head>` |
| Opening hours | `index.html`: hero facts and the **Visit** section |
| Address, phone, email, map link | `index.html`: **Visit** section and JSON-LD |
| Social links and hashtag | `index.html`: **Visit** section |
| Your story | `index.html`: **About** section |
| Products and prices | `index.html`: **Specials** cards |
| Santa's schedule | `index.html`: **Experiences** |
| Gift-station surprises | `js/main.js`: `surprises` list. Only promise offers you'll honour. |
| Text printed on photos | `js/photobooth.js`: `CONFIG` at the top |
| Domain, canonical URL, share image | `index.html` `<head>`, plus `robots.txt` and `sitemap.xml` |
| Share preview image | Add `assets/og-image.jpg` (1200×630), then uncomment the `og:image` tags |

## Gallery photos

The gallery currently shows illustrations in `assets/gallery/*.svg`. To use real photos:

1. Export each photo at **1600 px wide** as **WebP or JPEG (about 80% quality)**. Aim for under 300 KB each.
2. Put them in `assets/gallery/`.
3. In `index.html`, change the `src` and `data-full` paths, the `width`/`height` values and the `alt` text, which should describe what's in the photo.
4. Use only photos you took or have permission to use. Get consent before publishing photos where people's faces are recognisable.

## The photo booth

- The camera starts only when the visitor taps **Start camera**. It stops when they tap **Stop**, scroll away or switch tabs.
- The photo is composed on a `<canvas>` (frame, stickers, booth name and hashtag) and saved as a JPEG on the device.
- On phones, **Save / Share** opens the system share sheet. On iPhone, that's the easiest way to save straight to Photos.
- If the camera is blocked or missing, visitors can pick a photo from their gallery. It's still processed only on their device.
- Inside the Instagram, Facebook and TikTok in-app browsers, the camera is often blocked, so the page shows a hint to open it in Safari or Chrome. At the booth, use a **QR code** sign: QR codes open the phone's normal browser.

## Hosting (free options)

Any static host works and gives you HTTPS, which the camera needs:

- **Netlify** or **Cloudflare Pages**: drag-and-drop the folder or connect a Git repo.
- **GitHub Pages**: push the repo, then turn on Pages in the repository settings.

## Privacy and licensing notes

- The site uses no cookies, trackers or analytics. If you add analytics, prefer a cookie-free option.
- Fonts (Playfair Display, Inter, Great Vibes) come from Google Fonts under the SIL Open Font License. For maximum privacy you can self-host them. Download the files from [google-webfonts-helper](https://gwfh.mranftl.com/fonts) and replace the Google Fonts `<link>`.
- The **code** is MIT-licensed (see `LICENSE`). The booth's name, logo, photos and text belong to their owner and are **not** covered by the MIT license.

## Accessibility

- Snow, flicker and other motion turn off for visitors with **Reduce motion** enabled. Light flicker is slow, well below 3 flashes per second.
- Includes keyboard navigation, visible focus, a skip link and screen-reader labels for every interactive element.
- Photo booth stickers can be placed with the keyboard: focus the preview, press Enter to select a sticker, use the arrow keys to move it, +/− to resize and Delete to remove.

## Project structure

```
index.html            page markup, SEO meta and structured data
css/styles.css        all styles (tokens, components, sections, responsive, motion)
js/snow.js            canvas snowfall
js/sound.js           Web Audio music and sound effects (off by default)
js/main.js            loader, navigation, ornaments, gifts, gallery and lightbox
js/photobooth.js      camera, frames, stickers, capture, save and share
assets/               favicon and gallery illustrations
```
