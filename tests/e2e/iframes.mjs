import assert from "node:assert/strict";

export async function checkFrames(coddy, page, tab) {
  await page.evaluate(async () => {
    const add = async (doc, srcdoc, sandbox = false) => {
      const frame = doc.createElement("iframe");
      frame.style.cssText = "position:absolute;left:45px;top:50px;width:460px;height:300px;border:6px solid;transform:scale(.8);transform-origin:top left";
      if (sandbox) frame.setAttribute("sandbox", "");
      const ready = new Promise((resolve) => (frame.onload = () => resolve()));
      frame.srcdoc = srcdoc;
      doc.body.append(frame);
      await ready;
      return frame;
    };
    const outer = await add(document, "<p>Outer content</p>");
    outer.id = "outer";
    await add(outer.contentDocument, `<p>Nested content</p>
      <button onclick="this.textContent='Done'" onmouseover="if(document.elementFromPoint(event.clientX,event.clientY)===this)this.dataset.hovered='yes'">Run</button>
      <input aria-label="Nested name" value="old"><input type="password" value="private" aria-label="PIN">
      <input type="file" aria-label="Nested file">`);
    const blocked = await add(document, "<button>Forbidden</button>", true);
    blocked.id = "blocked";
    blocked.style.left = "520px";
    scrollTo(0, 0);
  });
  const snap = await coddy.command("snapshot", tab);
  assert.match(snap.text, /Outer content/);
  assert.match(snap.text, /Nested content/);
  assert.doesNotMatch(JSON.stringify(snap), /Forbidden|private/);
  assert.ok(snap.elements.some((e) => e.tag === "iframe" && e.inaccessible && !e.ref));
  const item = (name) => snap.elements.find((e) => e.name === name);
  assert.equal(item("PIN").value, "(hidden)");
  const act = (action, params) => coddy.command(action, { ...tab, params });
  const blocked = snap.elements.find((e) => e.inaccessible);
  await assert.rejects(act("click", { x: blocked.x, y: blocked.y }), (e) => e.data?.reason === "cross_origin_frame");
  await act("hover", { x: item("Run").x, y: item("Run").y });
  await act("click", { ref: item("Run").ref });
  await act("type", { ref: item("Nested name").ref, text: "hello", clear: true });
  await act("press", { key: "Backspace" });
  await act("upload_file", { ref: item("Nested file").ref, filename: "inner.txt", transfer_id: coddy.stage(Buffer.from("inside"), true) });
  assert.deepEqual(await page.evaluate(() => {
    const doc = document.querySelector("#outer").contentDocument.querySelector("iframe").contentDocument;
    const button = doc.querySelector("button");
    return [button.dataset.hovered, button.textContent, doc.querySelector("input").value, doc.querySelector('[type=file]').files[0]?.name];
  }), ["yes", "Done", "hell", "inner.txt"]);
  await page.evaluate(() => {
    const outer = document.querySelector("#outer");
    const doc = outer.contentDocument.querySelector("iframe").contentDocument;
    const after = document.createElement("button");
    after.id = "after";
    after.textContent = "After";
    outer.after(after);
    doc.querySelector('[type=file]').focus();
  });
  await act("press", { key: "Tab" });
  assert.equal(await page.evaluate(() => document.activeElement.id), "after");
  await act("press", { key: "Shift+Tab" });
  assert.equal(await page.evaluate(() => document.activeElement.id), "outer");
  await page.evaluate(() => {
    const outer = document.querySelector("#outer");
    const doc = outer.contentDocument.querySelector("iframe").contentDocument;
    doc.querySelector("input").onclick = () => document.querySelector("#blocked").contentWindow.focus();
  });
  await assert.rejects(act("type", { ref: item("Nested name").ref, clear: true, text: "no" }),
    (e) => e.data?.reason === "cross_origin_frame");
  await page.evaluate(() => {
    const outer = document.querySelector("#outer");
    outer.style.transform = "scaleX(-1)";
    outer.style.transformOrigin = "center";
  });
  await assert.rejects(act("click", { x: 150, y: 180 }), (e) => e.data?.reason === "cross_origin_frame");
  await page.evaluate(() => {
    const outer = document.querySelector("#outer");
    outer.style.transform = "none";
    const doc = outer.contentDocument.querySelector("iframe").contentDocument;
    doc.body.style.overflow = "clip";
    doc.documentElement.style.overflow = "clip";
    doc.querySelector("button").style.width = "2000px";
  });
  await assert.rejects(act("click", { ref: item("Run").ref }), (e) => e.data?.reason === "page_changed");
  await page.evaluate(() => new Promise((resolve) => {
    const frame = document.querySelector("#outer");
    frame.onload = () => resolve();
    frame.srcdoc = "<button>Replacement</button>";
  }));
  await assert.rejects(act("click", { ref: item("Run").ref }), (e) => e.data?.reason === "page_changed");
  await page.evaluate(() => scrollTo(0, 0));
  await act("scroll", { x: 150, y: 180, dy: 200 });
  await page.waitForFunction(() => scrollY > 0);

  // XHTML uses lowercase tagName. Its nested, opaque data: document must
  // still be a frame boundary for both snapshots and pointer actions.
  await page.evaluate(async () => {
    const outer = document.querySelector("#outer");
    const xml = `<html xmlns="http://www.w3.org/1999/xhtml"><body>
      <iframe title="Isolated" src="data:text/html,Forbidden"></iframe></body></html>`;
    const url = URL.createObjectURL(new Blob([xml], { type: "application/xhtml+xml" }));
    const loaded = new Promise((resolve) => (outer.onload = () => resolve()));
    outer.src = url;
    outer.removeAttribute("srcdoc");
    await loaded;
    URL.revokeObjectURL(url);
    scrollTo(0, 0);
  });
  const xml = await coddy.command("snapshot", tab);
  const isolated = xml.elements.find((e) => e.name === "Isolated");
  assert.ok(isolated?.inaccessible);
  assert.doesNotMatch(xml.text, /Forbidden/);
  await assert.rejects(act("click", { x: isolated.x, y: isolated.y }), (e) => e.data?.reason === "cross_origin_frame");
}
