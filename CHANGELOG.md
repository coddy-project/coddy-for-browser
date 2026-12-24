# Changelog

Every version that reaches people has a section here, under its number: the release on GitHub shows it as "What
changed" and addons.mozilla.org as the version's release notes. A pull request that changes the extension adds its
lines under the version it raises `package.json` to.

## 0.2.3

- Coddy now tells you when Chrome or Firefox blocks extensions on a store dashboard and you need to edit the listing
  manually. It also distinguishes a missing site permission from a failure it cannot explain.

## 0.2.2

- Sites that check the file type on upload now receive a MIME type for PNG, JPEG, WebP, GIF, PDF and TXT files.
  The extension uses the last filename extension and leaves the type empty for other files.

## 0.2.1

- A snapshot of a page reads its same-origin frames up to ten levels deep: their text and element references appear
  inside the page's snapshot, and clicking, hovering, typing and file uploads reach elements inside them.
- Positions in frames use the coordinates of the whole viewport, so clicks land where they are seen.
- A frame of another origin or a sandboxed frame with an opaque origin is marked as inaccessible and read as nothing;
  open its website in a tab of its own and allow it when the extension asks, if Coddy should work with it.

## 0.2.0

- Experimental Safari build for macOS, iPhone and iPad. It needs a Coddy server that accepts Safari extensions.
- GitHub releases include an unsigned macOS app, an iOS Simulator app and an Xcode project with the Safari extension.
- A separate package for Android Chromium browsers that can load Manifest V3 extensions. Google Chrome on phones
  cannot install this package.
- Both builds open chat and permission prompts in tabs and use page events for input. Screenshots are unavailable.

## 0.1.9

- A lock to the left of the tab title replaces Share and Take back. Click the open lock to share a tab or the closed lock to stop sharing it.
- The extension has a new Coddy icon and an updated color palette in settings and standalone windows.

## 0.1.8

- Screenshots are no longer bounded in size: a large or zoomed-out page is captured whole instead of failing with a
  size error. Needs a Coddy server that accepts large frames (coddy-agent #788).

## 0.1.7

- The extension sends JPEG screenshots up to 4 MiB and reports a size error for larger images.

## 0.1.6

- You can connect to a Coddy server over HTTP on a trusted LAN. Use HTTPS on untrusted networks to protect the
  extension key and tab data.

## 0.1.5

- The settings page has a **Side panel** card with **Show the chat of the active tab**, off by default. With it on,
  coming to a tab a chat of your server works in shows that chat in the panel. You turn it on yourself because the web
  UI clears a message you have not sent when the chat changes.
- The strip of the side panel shows the tab you come to at once instead of within a second.
- Both READMEs say how to install the extension in ungoogled-chromium, which does not install extensions through the
  interface of the Chrome Web Store.

## 0.1.4

- The settings page has an **Interface scale**, from 50% to 200%, for the side panel, the web UI in it, the windows with
  questions and the settings page itself. An open panel takes a new value within a second and keeps the chat open.
- A question taller than the side panel scrolls, so its Decline button can always be reached, and **Share** stays in
  the strip of a narrow panel.
- Both READMEs explain what else decides the size of the panel in each browser. In Chrome and Yandex Browser the panel
  follows the zoom of the settings page, and in Firefox for Android the font size and the display size of Android.

## 0.1.3

- Both READMEs link to the Chrome Web Store and Firefox Add-ons, with store installation as the default. Firefox
  on desktop and Android uses the same listing and package; Android requires a compatible version published on AMO.
- Installation instructions distinguish browser-managed store updates from manual updates of unpacked builds and
  temporary add-ons, and explain why Chrome may wait until a restart to install an update.
- The READMEs include fresh screenshots, a quick start and troubleshooting; developer instructions live in
  CONTRIBUTING.md and CONTRIBUTING.ru.md.
- The Chrome Web Store reviewers have test instructions for trying the extension without a Coddy server.

## 0.1.2

The first version for the stores since 0.1.0; 0.1.1 was a release on GitHub of the same extension.

- Chrome and Yandex Browser: the extension no longer asks for access to every website at install. It holds this
  machine's addresses only, and asks the browser for a website when you allow it - in a question, in the list of the
  settings page, with the switch for every website - and for a Coddy server on another machine when you save its
  address. The browser asks once per website. A website you took back in the browser's site access menu is asked
  about again.
- Firefox for Android 142 and later, from the same package as Firefox. The extension keeps its tab groups itself,
  since Firefox for Android has none; the web UI and the questions about websites open in tabs; Share and Take back
  act on the page you looked at last; a page Coddy clicks in or takes a picture of comes to the front first.
- Firefox 140 or later is required: the data collection permissions of the extension reached Firefox in 140.
- Firefox: a screenshot has one image pixel per CSS pixel of the page on a HiDPI screen and on a zoomed page too.
- The Stop button on a page Coddy works in keeps its size on a page shown zoomed out, as phones show pages made for
  a desktop.
- The README (https://github.com/coddy-project/coddy-for-browser) describes the three setups of a phone: Coddy in
  Termux on the phone, Coddy on another machine behind HTTPS, and the phone as a node of a swarm.
- Every version sent to addons.mozilla.org carries its release notes and notes for Mozilla's reviewers.

## 0.1.0

The first release, for Chrome, Yandex Browser and Firefox.

- The web UI of your Coddy server beside the page: the side panel in Chrome, the sidebar in Firefox, a window of its
  own in Yandex Browser.
- Coddy reaches only the tabs in its tab groups: the tabs you share and the tabs a chat opens, each chat in a group
  of its own.
- A question before Coddy's first action on a website, for the chat or always, and a question before a chat of
  another Coddy process uses the browser.
- Reading pages, clicking, typing, keys, scrolling, screenshots and files both ways, and a Stop button on the page
  Coddy works in.
