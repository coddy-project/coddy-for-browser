// The browser's own grant of websites to the extension, which scripting and
// fetch need. Chrome grants this machine's addresses at install and every
// other website at run time, on the person's word in a page of the extension
// (optional_host_permissions), so the store sees no request for every website.
// The Firefox build holds <all_urls> from the install, which tabs.captureTab
// needs, and asks nothing. What Coddy may do is still the extension's own
// approvals (approvals.js); the browser's grant only follows them.

import { accessPatterns } from "./policy.js";
import { failure } from "./rpc.js";

// EVERY_SITE is what the switch for every website asks the browser for.
export const EVERY_SITE = ["http://*/*", "https://*/*"];

// asksForSites says whether the browser grants websites at run time.
export function asksForSites(api) {
  return Boolean(api.runtime.getManifest().optional_host_permissions?.length);
}

// Safari rejects ports in WebExtension match patterns. Remove them only
// at the permissions API boundary; Coddy grants still match exact origins.
function browserPatterns(api, patterns) {
  if (!api.runtime.getURL?.("").startsWith("safari-web-extension://")) return patterns;
  return patterns.map((pattern) => pattern.replace(/:\d+(?=\/\*$)/, ""));
}

// requestAccess asks the browser for the patterns. It is called in the click
// that answers, before anything is awaited: the browser shows its prompt only
// for a person's gesture, and answers at once for what it granted already.
export async function requestAccess(api, patterns) {
  if (!asksForSites(api) || !patterns.length) return true;
  const sites = { origins: browserPatterns(api, patterns) };
  try {
    return await api.permissions.request(sites);
  } catch (error) {
    // Mobile Chromium can fail to find a prompt window even for an
    // install-time grant. Never substitute a grant for an explicit denial.
    const manifest = api.runtime.getManifest();
    if (manifest.background?.service_worker && !manifest.side_panel && (await api.permissions.contains(sites)))
      return true;
    throw error;
  }
}

// hasAccess says whether the browser lets the extension into origin.
export async function hasAccess(api, origin) {
  if (!asksForSites(api)) return true;
  return (await siteGrant(api, origin)) === true;
}

// A failed lookup must deny access, but does not prove a grant is missing.
async function siteGrant(api, origin) {
  try {
    return await api.permissions.contains({ origins: browserPatterns(api, accessPatterns(origin)) });
  } catch {
    return null;
  }
}

// Diagnose only a rejected injection, never a URL alone or an exception
// returned by the page. Browser messages can contain the full private URL.
export async function scriptFailure(api, origin, error) {
  const extension = api.runtime.getURL("");
  const message = error?.message || "";
  const chromeStore = extension.startsWith("chrome-extension://") &&
    (origin === "https://chrome.google.com" || origin === "https://chromewebstore.google.com");
  const firefoxStore = extension.startsWith("moz-extension://") && origin === "https://addons.mozilla.org" &&
    api.runtime.getManifest().permissions.includes("<all_urls>");
  const missingHost = /^Missing host permission for the tab\.?$/i.test(message);
  if ((chromeStore && /^The extensions gallery cannot be scripted\.?$/i.test(message)) || (firefoxStore && missingHost))
    return failure("browser_restricted", "This browser blocks extensions on this page. The user must finish the task manually in the store dashboard.");

  const permissionError = missingHost || /must request permission to access this host\.?$/i.test(message);
  if (permissionError && asksForSites(api) && (await siteGrant(api, origin)) === false)
    return failure("host_permission_required", "The extension lacks access to this site. Ask the user to allow this site in Coddy and accept the browser prompt.");
  return failure("page_access_unknown", "The browser could not run the extension on this page. The cause is unclear. Ask the user to check the tab and its site access.");
}
