import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { asksForSites, requestAccess, hasAccess, EVERY_SITE } from "../src/access.js";
import { manifests } from "../scripts/build.mjs";

const base = JSON.parse(await fs.readFile(new URL("../src/manifest.json", import.meta.url), "utf8"));

// fakeBrowser answers getManifest with one family's manifest and keeps the
// origins it granted, the way permissions.contains and request see them.
function fakeBrowser(manifest, granted = []) {
  const calls = [];
  const have = new Set(granted);
  return {
    calls,
    runtime: { getManifest: () => manifest },
    permissions: {
      async request({ origins }) {
        calls.push(["request", origins]);
        for (const o of origins) have.add(o);
        return true;
      },
      async contains({ origins }) {
        calls.push(["contains", origins]);
        return origins.every((o) => have.has(o));
      },
    },
  };
}

test("Chrome asks for a website when the person allows it, and knows what it granted", async () => {
  const chrome = fakeBrowser(manifests(base, "1").chrome);
  assert.equal(asksForSites(chrome), true);
  assert.equal(await hasAccess(chrome, "https://example.com"), false);
  assert.equal(await requestAccess(chrome, ["https://example.com:443/*"]), true);
  assert.equal(await hasAccess(chrome, "https://example.com"), true);
  assert.deepEqual(chrome.calls[1], ["request", ["https://example.com:443/*"]]);
  await requestAccess(chrome, EVERY_SITE);
  assert.deepEqual(chrome.calls.at(-1), ["request", ["http://*/*", "https://*/*"]]);
});

test("the Firefox build holds every website from the install and asks nothing", async () => {
  const firefox = fakeBrowser(manifests(base, "1").firefox);
  assert.equal(asksForSites(firefox), false);
  assert.equal(await requestAccess(firefox, ["https://example.com:443/*"]), true);
  assert.equal(await hasAccess(firefox, "https://example.com"), true);
  assert.deepEqual(firefox.calls, []);
});

test("a browser that cannot tell keeps the extension out", async () => {
  const chrome = fakeBrowser(manifests(base, "1").chrome);
  chrome.permissions.contains = async () => {
    throw new Error("Invalid value for origin pattern");
  };
  assert.equal(await hasAccess(chrome, "https://example.com"), false);
});

test("Safari asks and checks without ports, including for loopback IPv6", async () => {
  const safari = fakeBrowser(manifests(base, "1").safari);
  safari.runtime.getURL = () => "safari-web-extension://test/";
  const requested = ["http://127.0.0.1:60658/*", "https://[::1]:8443/*", "http://*/*"];
  await requestAccess(safari, requested);
  assert.deepEqual(safari.calls[0], ["request", ["http://127.0.0.1/*", "https://[::1]/*", "http://*/*"]]);
  assert.equal(await hasAccess(safari, "http://127.0.0.1:60658"), true);
  assert.equal(await hasAccess(safari, "https://[::1]:8443"), true);
  assert.equal(requested[0], "http://127.0.0.1:60658/*");
});

test("mobile Chromium without a prompt window needs a confirmed grant", async () => {
  const local = ["http://127.0.0.1:19851/*"];
  const mobile = fakeBrowser(manifests(base, "1")["chrome-mobile"], local);
  mobile.permissions.request = async () => {
    throw new Error("Could not find an active window.");
  };
  assert.equal(await requestAccess(mobile, local), true);
  await assert.rejects(requestAccess(mobile, EVERY_SITE), /active window/);
  mobile.permissions.request = async () => false;
  assert.equal(await requestAccess(mobile, local), false);
});
