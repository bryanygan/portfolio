# Off the Clock

Both illustrations were created with the built-in imagegen tool and converted to WebP for the site. The inner spread uses the cover as its style reference. The hinge divides the spread at 50%. If the objects move in a future print, update the hotspot percentages in [catalog.ts](./catalog.ts).

## [Cover](../../../public/vinyl/cover.webp)

Create the actual flat square album cover artwork, edge to edge all the way to the corners, perfectly straight-on square print. A striking indie jazz / city pop vinyl LP. Evocative view of Philadelphia at sunset from an elevated railway, a tiny solitary silhouette wearing headphones leaning on the bridge rail, a few overhead crossing electrical wires, dramatic graphic repeating lines of tracks leading in perspective to iconic Philadelphia skyscraper silhouettes in the distance. A huge flat vermilion orange sun against rich electric ultramarine cobalt blue sky with a few peach twilight clouds, cream streaks of light, deep inky navy shadows. Lush grainy textured analog Japanese screenprint, rich ink, halftone, sophisticated detailed illustration with big graphic shapes. Typography is crucial. At the TOP, set the huge perfectly legible ivory title "Off the Clock" across nearly the entire width, in bold funky tightly kerned italic retro 1970s serif display lettering, like a custom logotype. Under the title small neatly tracked cream sans capitals "BRYAN GAN". Keep the title in the sky, the sun centered slightly right below it and the person small towards left foreground. Only those two texts, no border, no vinyl disc, no mockup, no surface, no frame, no margin, no 3d perspective of the print. Square 1:1.

## [Gatefold](../../../public/vinyl/inside.webp)

Create the actual flat, very wide 2:1 panoramic illustration for an inner album jacket, edge to edge, strictly no text, no typography, no borders or crease. Same vibrant screenprint illustration style and palette as the supplied cover art, no title at all. A candid atmospheric still life, wide overhead three-quarter view looking down on a creative person's deep ultramarine blue desk by the window in Philadelphia in the late afternoon. Long peach shafts of sunlight and hard shadows slant across the rich textured blue surface. TOP LEFT quadrant centered at 24% across and 28% down: big well-loved over-ear silver and orange wired headphones. BOTTOM LEFT quadrant at 25% across 73% down: an orange paper concert ticket stub with a barcode and tiny illegible lines, next to a couple of small candid printed photos of a Philadelphia concert stage with orange spotlights. TOP RIGHT quadrant centered at 73% across 28% down: an open cream Chinese takeout box of noodles with chopsticks. BOTTOM RIGHT centered at 76% across 74% down: a few scattered cream and red playing cards featuring the eight of hearts. Leave breathing room between objects, keep these four main objects distinct and clearly recognizable. A partial cream mechanical keyboard clips the edge at top center of frame and headphone wire snakes through the composition. Inky deep navy shadows, bright ultramarine cobalt blue and punchy vermilion orange accents and creamy highlights. Rich printed paper texture and analog grain, halftone dots, nostalgic Japanese city pop screen print. One uninterrupted panoramic landscape composition, no grid, no panels, no people, no text.

## 3D models

`models/*.py` build the turntable and crate in Blender 5.3, bake their wood and
occlusion textures, and export to `public/vinyl/models`:

    blender -b -P models/turntable.py
    blender -b -P models/crate.py

The turntable script writes its occlusion map to `.tmp/turntable-ao.png`; convert
it to `public/vinyl/models/turntable-ao.webp`. Deck dimensions are repeated in
`grooves.ts`.

## Data

- `scripts/vinyl/collection.mjs` turns a Discogs export into the collection crate.
- `scripts/vinyl/pressings.mjs` holds the hand-matched colours for each pressing.
- `scripts/vinyl/live.mjs` presses the concert log into the live records and sleeves:
  one per festival, the rest filed by venue.

## Concert footage

An artist only gets a video matched to them by hand, or marked confirmed in the
concert log. "Likely" ones wait in the matcher. The album exports (any number of zips),
`concert_edits_v2.json` and `lastfm.csv` live in the ignored `gallery/` folder.

    node scripts/vinyl/previews.mjs   # after each new export: previews, and tags confirmed videos
    npm run match                     # match videos to artists, then Update the site

Matches are saved in `scripts/vinyl/matches.json`. The clips are HLG HDR, so
`footage.mjs` converts them with ffmpeg's `libplacebo` (BT.2390 to BT.709); dropping
them straight to 8-bit is what washed the colours out.


## Smaller downloads

After changing a model in `models/` or re-importing the collection, run
`scripts/vinyl/assets.mjs` (its first lines say how). It writes the packed models,
the phone-size jacket art and the small cover sheet the crate falls back on.

## Where the clips live

The 172 concert clips are git-ignored. `npm run upload` sends new and changed ones to a
Cloudflare R2 bucket (`bryangan-media`, or `VIDEO_BUCKET`). The published site plays
them from https://media.bryangan.com, which is also allowed in `public/_headers`; `npm run dev`
uses the local files. After matching new videos, upload before publishing.
