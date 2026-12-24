// Prints the notes of a release: what changed (the version's section of
// CHANGELOG.md), where the version is published and what each attached package
// is. The release workflow writes them; the README says the same at length. A
// store is named only when the release is sent there (CWS_PUBLISH, AMO_PUBLISH
// set to true); CWS_EXTENSION_ID names the Chrome Web Store item.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { changelogSection } from "./changelog.mjs";

export function releaseNotes(version, env = {}, changelog = "") {
  const chrome = `coddy-for-browser-chrome-${version}.zip`;
  const firefox = `coddy-for-browser-firefox-${version}.zip`;
  const stores = [
    env.CWS_PUBLISH === "true" &&
      env.CWS_EXTENSION_ID &&
      `- **Chrome, Yandex Browser:** [Chrome Web Store](https://chromewebstore.google.com/detail/${env.CWS_EXTENSION_ID})`,
    env.AMO_PUBLISH === "true" && "- **Firefox:** [addons.mozilla.org](https://addons.mozilla.org/firefox/addon/coddy-for-browser/)",
  ].filter(Boolean);
  const published = stores.length ? `\nThe stores publish this version once their review passes:\n\n${stores.join("\n")}\n` : "";
  const section = changelogSection(changelog, version);
  const changed = section ? `\n## What changed\n\n${section}\n` : "";
  return `Coddy for Browser ${version}: the extension that lets your own Coddy work in your browser.
${changed}${published}
| Package | Browsers |
| --- | --- |
| \`${chrome}\` | Chrome, Yandex Browser and other Chromium browsers |
| \`coddy-for-browser-chrome-mobile-${version}.zip\` | Android Chromium browsers with MV3 extension support, not Google Chrome on phones |
${env.BUILD_SAFARI === "true" ? `| \`coddy-for-browser-safari-${version}.zip\` | Safari Web Extension resources for macOS, iOS and iPadOS; not a signed app |
| \`coddy-for-browser-safari-macos-unsigned-${version}.zip\` | Unsigned macOS host app with the Safari extension |
| \`coddy-for-browser-safari-ios-simulator-${version}.zip\` | iOS Simulator host app, not for physical devices |
| \`coddy-for-browser-safari-xcode-${version}.zip\` | Xcode project with extension resources for both platforms. Configure signing for your device. |
` : ""}| \`${firefox}\` | Firefox 140 and later, Firefox for Android 142 and later; unsigned |

**Chrome, Yandex Browser, from the package.** Unpack \`${chrome}\` into a folder you keep, open \`chrome://extensions\` (\`browser://extensions\` in Yandex Browser), turn on Developer mode, press Load unpacked and choose the folder.

**Firefox, from the package.** Open \`about:debugging#/runtime/this-firefox\`, press Load Temporary Add-on and choose \`${firefox}\`; Firefox removes a temporary add-on when it closes. Firefox Developer Edition and Nightly keep it installed from \`about:addons\` (Install Add-on From File) once \`xpinstall.signatures.required\` is \`false\` in \`about:config\`.

Then connect it to your \`coddy serve\` in the extension's settings: https://coddy.dev/docs/features/browser
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const version = process.argv[2];
  if (!version) throw new Error("usage: release-notes.mjs <version>");
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const changelog = fs.existsSync(path.join(root, "CHANGELOG.md")) ? fs.readFileSync(path.join(root, "CHANGELOG.md"), "utf8") : "";
  process.stdout.write(releaseNotes(version, process.env, changelog));
}
