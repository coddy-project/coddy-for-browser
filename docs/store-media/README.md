# Store media

Upload-ready assets for Coddy for Browser. These files do not change the extension package or its version. Do not merge a media-only change to `main` just to update a listing: `RELEASE_ON_MERGE` also releases documentation merges.

## Chrome Web Store

Upload the five numbered PNGs from `cws/media/` in numerical order. Each is 1280 x 800, RGB PNG, with no external border or letterboxing. The third image is an explanatory overview assembled from two genuine approval captures, not a single browser state. The last image demonstrates the light theme.

Use `cws/media/promo-small.png` for the 440 x 280 small promo tile and `cws/media/promo-marquee.png` for the 1400 x 560 marquee. Both use the existing Coddy icon, outlined wordmarks and a purple palette. They contain no rating, award, ranking or performance claims. Editable SVG files are beside them.

The Chrome dashboard accepts a YouTube URL for video, not an MP4 upload. Video was explicitly deferred for this set.

## Firefox Add-ons

Recommended order:

1. `amo/media/desktop-sidebar.png`;
2. `amo/media/android-chat.png`;
3. `amo/media/android-approval.png`;
4. `amo/media/android-working.png`.

The Firefox for Android screenshots come from an Android emulator and retain their original 540 x 1200 portrait size. Their portrait format preserves the mobile interface instead of stretching it into a desktop aspect ratio. AMO's live upload form accepts PNG and JPG up to 2400 x 1800; the documentation's 1280 x 800 guidance describes the display size. `amo/media/android-overview.png` is an optional 1280 x 800 arrangement of the three mobile captures, without overlaid text.

AMO has one screenshot set with localized captions. English and Russian captions, source files and composition notes are in [captions.json](captions.json). No Chrome screenshots belong in this gallery.

## Sources and privacy

The desktop captures in `docs/screenshots/` show extension 0.1.9 in Chromium and Firefox. A local Coddy server used a scripted model to answer the question "Where can I use Coddy?" with the coddy.dev home page open. A test server sent the remote chat request. The settings page shows a blank key field, a loopback address and a generic browser name.

Keep the device pixel ratio at 1 and both browser and extension zoom at 100%. For the English and Russian READMEs, capture the browser at 1920 x 1080 with about 480 pixels for the panel. Capture the full settings page at 1920 pixels wide.

For the store galleries, use a separate 2560 x 1600 window with about 620 pixels for the panel. The gallery script halves these browser captures to 1280 x 800. For settings, it crops the first three cards before scaling the image. The permission overview shows two 620-pixel panel captures at 510 pixels each. See `captions.json` for the source of each image.

## Rebuild

Python 3 with Pillow, and the DejaVu Sans font files at `/usr/share/fonts/truetype/dejavu/`:

```bash
python3 scripts/store-media.py
```

To render the promotional SVG sources, install librsvg and ImageMagick:

```bash
rsvg-convert cws/media/promo-small.svg | convert png:- -background '#100d1a' -alpha remove -alpha off -type TrueColor PNG24:cws/media/promo-small.png
rsvg-convert cws/media/promo-marquee.svg | convert png:- -background '#100d1a' -alpha remove -alpha off -type TrueColor PNG24:cws/media/promo-marquee.png
```

Open [the contact sheet](index.html) to review the set before uploading. Check the saved listing after upload; selecting a file or seeing a successful local build does not prove the gallery was saved. Do not cancel a pending extension review to upload these assets without approval.

Current [upload status and blockers](upload-status.md) are recorded separately. No gallery upload has been saved by this agent.

## Requirements checked

- [Chrome image requirements](https://developer.chrome.com/docs/webstore/images), including five screenshots at most and exact promo sizes;
- [Chrome listing fields](https://developer.chrome.com/docs/webstore/cws-dashboard-listing), including YouTube video URLs;
- [Chrome listing best practices](https://developer.chrome.com/docs/webstore/best_listing), including genuine, readable UI and consistent branding;
- [Mozilla listing guidance](https://extensionworkshop.com/documentation/develop/create-an-appealing-listing/), including a recommended 1280 x 800 canvas, translated captions and minimal image text.
