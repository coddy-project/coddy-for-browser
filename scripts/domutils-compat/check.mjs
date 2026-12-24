import assert from "node:assert/strict";
import { load } from "cheerio";

// A manifest-only lint can pass even when the selector adapter is broken.
const page = load('<head><script src="panel.js"></script></head>');
assert.equal(page("head > script[src]").attr("src"), "panel.js");
