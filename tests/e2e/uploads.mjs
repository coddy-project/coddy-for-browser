import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

export async function checkUploads(coddy, page, tab, ref) {
  const png = await readFile(new URL("../../src/icons/icon-128.png", import.meta.url));
  await page.evaluate(() => {
    const input = document.querySelector("#file");
    window.uploadEvents = [];
    for (const event of ["input", "change"])
      input.addEventListener(event, () => window.uploadEvents.push([event, input.files[0].type]));
  });
  for (const [filename, bytes, type] of [
    ["icon-128.png", png, "image/png"],
    ["icon.unknown", png, ""],
    ["example.txt", Buffer.from("upload fixture"), "text/plain"],
  ]) {
    const params = { ref, transfer_id: coddy.stage(bytes, true), filename };
    const result = await coddy.command("upload_file", { ...tab, params });
    assert.deepEqual([result.filename, result.bytes], [filename, bytes.length]);
    const { data, ...observed } = await page.evaluate(async () => {
      const file = document.querySelector("#file").files[0];
      const form = new FormData();
      form.append("upload", file);
      const body = await new Response(form).text();
      return {
        name: file.name, size: file.size, type: file.type,
        events: window.uploadEvents.splice(0),
        part: body.match(/^Content-Type: ([^\r\n]+)/im)?.[1],
        data: Array.from(new Uint8Array(await file.arrayBuffer())),
      };
    });
    assert.deepEqual(Buffer.from(data), bytes);
    assert.deepEqual(observed, {
      name: filename, size: bytes.length, type,
      events: [["input", type], ["change", type]],
      part: type || "application/octet-stream",
    });
  }
  assert.equal(await page.title(), "uploaded example.txt");
}
