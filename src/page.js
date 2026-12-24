// pageAction is serialized by scripting.executeScript and runs in the page's
// isolated world. Keep every helper inside it, and never accept JavaScript
// source from a page or from Coddy.
export function pageAction(action, params) {
  if (!params.expected_origin || location.origin !== params.expected_origin)
    throw new Error("The page changed before the action; take a new snapshot");
  const state = (globalThis.__coddyPageState ||= { refs: new Map(), nonce: "" });
  const visible = (e) => {
    if (!e.getClientRects().length) return false;
    const style = getComputedStyle(e);
    return style.visibility !== "hidden" && style.display !== "none";
  };
  // Constructors belong to the element's own window, not the top page.
  const isInput = (e) => !!e && e instanceof e.ownerDocument.defaultView.HTMLInputElement;
  const isTextarea = (e) => !!e && e instanceof e.ownerDocument.defaultView.HTMLTextAreaElement;
  const maxDepth = 10;
  const childDocument = (frame) => {
    try {
      const doc = frame.contentDocument;
      // The effective origin covers inherited about:blank and srcdoc, but
      // excludes sandboxed documents even when their URL looks local.
      return doc?.defaultView?.origin === params.expected_origin ? doc : null;
    } catch (error) {
      if (error.name !== "SecurityError") throw error;
      return null;
    }
  };
  // Bounding rectangles only invert positive, axis-aligned scaling and
  // translation. Never guess which nested origin a transformed point hits.
  const axisAligned = (frame) => {
    for (let e = frame; e; e = e.assignedSlot || e.parentElement || e.getRootNode().host) {
      const style = getComputedStyle(e);
      if (style.rotate !== "none" || style.perspective !== "none" || style.offsetPath !== "none") return false;
      if (style.scale !== "none" && style.scale.split(" ").some((v) => !(parseFloat(v) > 0))) return false;
      if (style.transform !== "none") {
        const m = new DOMMatrixReadOnly(style.transform);
        if (!m.is2D || m.a <= 0 || m.d <= 0 || m.b || m.c) return false;
      }
    }
    return true;
  };
  const accessibleChild = (e, depth) => depth < maxDepth && axisAligned(e) && childDocument(e);
  const frameBox = (frame) => {
    const r = frame.getBoundingClientRect();
    const sx = r.width / frame.offsetWidth || 1;
    const sy = r.height / frame.offsetHeight || 1;
    const style = getComputedStyle(frame);
    return {
      x: r.left + (frame.clientLeft + parseFloat(style.paddingLeft)) * sx,
      y: r.top + (frame.clientTop + parseFloat(style.paddingTop)) * sy,
      sx, sy,
    };
  };
  // Rebuild the chain after scrolling. A node in a replaced document can
  // still be connected to that document, but no longer belongs to this tab.
  const framesOf = (e) => {
    const frames = [];
    for (let doc = e.ownerDocument; doc !== document;) {
      const frame = doc.defaultView?.frameElement;
      if (!frame?.isConnected || childDocument(frame) !== doc || frames.length >= maxDepth)
        throw new Error("The frame changed; take a new snapshot");
      frames.push(frame);
      doc = frame.ownerDocument;
    }
    return frames;
  };
  const center = (e) => {
    const r = e.getBoundingClientRect();
    let x = r.x + r.width / 2;
    let y = r.y + r.height / 2;
    let view = e.ownerDocument.defaultView;
    let offscreen = false;
    for (const frame of framesOf(e)) {
      if (x < 0 || y < 0 || x >= view.innerWidth || y >= view.innerHeight) offscreen = true;
      const box = frameBox(frame);
      x = box.x + x * box.sx;
      y = box.y + y * box.sy;
      view = frame.ownerDocument.defaultView;
    }
    if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) offscreen = true;
    return { x: Math.round(x), y: Math.round(y), ...(offscreen ? { offscreen } : {}) };
  };
  const element = () => {
    const e = state.refs.get(params.ref);
    if (!e?.isConnected) throw new Error("The element is gone; take a new snapshot");
    framesOf(e);
    return e;
  };
  const viewport = () => ({ width: innerWidth, height: innerHeight, scale: devicePixelRatio });

  if (action === "viewport") return viewport();

  if (action === "history") {
    const back = params.direction === "back";
    if (!(back ? globalThis.navigation?.canGoBack : globalThis.navigation?.canGoForward)) return false;
    history.go(back ? -1 : 1);
    return true;
  }

  if (action === "snapshot") {
    state.refs.clear();
    // getRandomValues is available on plain HTTP pages too.
    state.nonce = crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8, "0");
    const items = [];
    let text = (document.body?.innerText || "").slice(0, 20000);
    const selector =
      'a[href],button,input,textarea,select,summary,[role],[contenteditable=""],[contenteditable="true"],[tabindex]:not([tabindex="-1"])';
    const secret = (e) =>
      isInput(e) &&
      (e.type === "password" || e.type === "hidden" || /one-time-code|cc-/.test(e.autocomplete || ""));
    const nameOf = (e) =>
      (
        e.getAttribute("aria-label") ||
        e.labels?.[0]?.innerText ||
        e.getAttribute("alt") ||
        e.getAttribute("title") ||
        e.innerText ||
        e.getAttribute("placeholder") ||
        e.getAttribute("name") ||
        ""
      )
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 200);
    const walk = (root, depth = 0) => {
      for (const e of root.querySelectorAll("*")) {
        if (items.length >= 500) return;
        if (e.shadowRoot) walk(e.shadowRoot, depth);
        if (items.length >= 500) return;
        if (/^(iframe|frame)$/.test(e.localName)) {
          if (!visible(e) || !e.clientWidth || !e.clientHeight) continue;
          const doc = accessibleChild(e, depth);
          items.push({ tag: e.localName, name: nameOf(e), ...center(e), inaccessible: !doc });
          if (doc) {
            if (text.length < 20000) text += ("\n" + (doc.body?.innerText || "")).slice(0, 20000 - text.length);
            walk(doc, depth + 1);
          }
          continue;
        }
        if (!e.matches(selector) || !visible(e)) continue;
        const ref = `${state.nonce}:${items.length + 1}`;
        state.refs.set(ref, e);
        const item = { ref, tag: e.tagName.toLowerCase(), name: nameOf(e), ...center(e) };
        const role = e.getAttribute("role");
        if (role) item.role = role;
        if (e.type && typeof e.type === "string" && e.tagName !== "BUTTON") item.type = e.type;
        if (e instanceof e.ownerDocument.defaultView.HTMLAnchorElement) item.href = e.href.slice(0, 500);
        if (!secret(e) && typeof e.value === "string" && e.value) item.value = e.value.slice(0, 200);
        if (secret(e) && e.value) item.value = "(hidden)";
        if (e.checked) item.checked = true;
        if (e.disabled) item.disabled = true;
        items.push(item);
      }
    };
    walk(document);
    return {
      url: location.href,
      title: document.title,
      text,
      elements: items,
      viewport: viewport(),
    };
  }

  if (action === "target") {
    const e = element();
    e.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
    if (params.focus) e.focus();
    return center(e);
  }

  // deepAt is the element at a viewport point, inside same-origin frames;
  // crossOrigin says the point lies in a frame of another website, which the
  // approval of this page does not cover.
  const deepAt = (x, y) => {
    let doc = document;
    let px = x;
    let py = y;
    for (let depth = 0; ; depth++) {
      let e = doc.elementFromPoint(px, py);
      while (e?.shadowRoot?.elementFromPoint) {
        const inner = e.shadowRoot.elementFromPoint(px, py);
        if (!inner || inner === e) break;
        e = inner;
      }
      if (!e || !/^(iframe|frame|object|embed)$/.test(e.localName)) return { element: e };
      const inner = accessibleChild(e, depth);
      if (!inner) return { element: e, crossOrigin: true };
      const box = frameBox(e);
      px = (px - box.x) / box.sx;
      py = (py - box.y) / box.sy;
      doc = inner;
    }
  };
  const focusedDeep = () => {
    let e = document.activeElement;
    for (let depth = 0; ; depth++) {
      while (e?.shadowRoot?.activeElement) e = e.shadowRoot.activeElement;
      if (!e || !/^(iframe|frame)$/.test(e.localName)) return { element: e };
      const inner = accessibleChild(e, depth);
      if (!inner) return { element: e, crossOrigin: true };
      e = inner.activeElement;
    }
  };

  if (action === "hit") {
    const target = params.ref && element();
    for (const p of params.points || []) {
      const hit = deepAt(p.x, p.y);
      if (hit.crossOrigin) return { crossOrigin: true };
      if (target && p === params.points[0] && target.ownerDocument !== document && !target.contains(hit.element))
        throw new Error("The frame target is covered or clipped; take a new snapshot");
    }
    if (params.focus && focusedDeep().crossOrigin) return { crossOrigin: true };
    return { crossOrigin: false };
  }

  // input is input through the page, where the browser has no debugger API
  // (Firefox): events dispatched to the element at a point. A page can tell
  // them from a person's (isTrusted is false), and some sites ignore them.
  if (action === "input") {
    const kind = params.kind;
    const opts = (e, x, y, extra = {}) => {
      for (const frame of framesOf(e).reverse()) {
        const box = frameBox(frame);
        x = (x - box.x) / box.sx;
        y = (y - box.y) / box.sy;
      }
      return { bubbles: true, cancelable: true, composed: true, view: e.ownerDocument.defaultView, clientX: x, clientY: y, ...extra };
    };
    const at = (x, y) => {
      const hit = deepAt(x, y);
      if (hit.crossOrigin) throw new Error("The point is inside a frame of another website; open its address in a tab of its own");
      if (!hit.element) throw new Error("Nothing is at that point of the page");
      return hit.element;
    };
    const pointer = (e, type, x, y, extra) => {
      const P = globalThis.PointerEvent || MouseEvent;
      e.dispatchEvent(new P(type, opts(e, x, y, { pointerId: 1, pointerType: "mouse", isPrimary: true, ...extra })));
    };
    const mouse = (e, type, x, y, extra) => e.dispatchEvent(new MouseEvent(type, opts(e, x, y, extra)));
    const move = (e, x, y, buttons = 0) => {
      pointer(e, "pointerover", x, y, { buttons });
      // enter events do not bubble: the target and each ancestor get one.
      for (let a = e; a; a = a.parentElement) {
        pointer(a, "pointerenter", x, y, { buttons, bubbles: false });
        mouse(a, "mouseenter", x, y, { buttons, bubbles: false });
      }
      mouse(e, "mouseover", x, y, { buttons });
      pointer(e, "pointermove", x, y, { buttons });
      mouse(e, "mousemove", x, y, { buttons });
    };
    const editable = (e) =>
      e && (e.isContentEditable || isTextarea(e) || (isInput(e) && !/^(checkbox|radio|button|submit|reset|file|image|range|color)$/.test(e.type)));
    const insert = (target, text) => {
      if (!text) return;
      target?.focus?.();
      // execCommand keeps the page's undo history and fires the input events
      // an editor listens to; a field it cannot reach gets the value set.
      if ((target?.ownerDocument || document).execCommand("insertText", false, text)) return;
      if (isInput(target) || isTextarea(target)) {
        const start = target.selectionStart ?? target.value.length;
        const end = target.selectionEnd ?? target.value.length;
        target.setRangeText(text, start, end, "end");
        target.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }));
      }
    };
    if (kind === "click") {
      const button = { left: 0, middle: 1, right: 2 }[params.button || "left"];
      if (button === undefined) throw new Error("button is left, right or middle");
      const count = Math.min(Math.max(Number(params.count) || 1, 1), 3);
      const e = at(params.x, params.y);
      move(e, params.x, params.y);
      for (let i = 1; i <= count; i++) {
        pointer(e, "pointerdown", params.x, params.y, { button, buttons: 1 << button, detail: i });
        mouse(e, "mousedown", params.x, params.y, { button, buttons: 1 << button, detail: i });
        if (i === 1 && typeof e.focus === "function") e.focus({ preventScroll: true });
        pointer(e, "pointerup", params.x, params.y, { button, detail: i });
        mouse(e, "mouseup", params.x, params.y, { button, detail: i });
        if (button === 0) mouse(e, "click", params.x, params.y, { button, detail: i });
        else if (button === 1) mouse(e, "auxclick", params.x, params.y, { button, detail: i });
        if (button === 0 && i === 2) mouse(e, "dblclick", params.x, params.y, { button, detail: 2 });
      }
      if (button === 2) mouse(e, "contextmenu", params.x, params.y, { button });
      return { ok: true, trusted: false };
    }
    if (kind === "hover") {
      move(at(params.x, params.y), params.x, params.y);
      return { ok: true, trusted: false };
    }
    if (kind === "type") {
      const { element, crossOrigin } = focusedDeep();
      if (crossOrigin) throw new Error("The focus is inside a frame of another website");
      if (params.clear) {
        const doc = element?.ownerDocument || document;
        if (isInput(element) || isTextarea(element)) element.select();
        else doc.execCommand("selectAll");
        if (!doc.execCommand("delete") && (isInput(element) || isTextarea(element))) {
          element.value = "";
          element.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "deleteContentBackward" }));
        }
      }
      insert(element, String(params.text ?? ""));
      return { ok: true, trusted: false };
    }
    if (kind === "press") {
      const parts = String(params.key || "").split("+").filter(Boolean);
      const name = parts.pop();
      if (!name) throw new Error("press needs a key");
      const mods = { ctrlKey: false, altKey: false, shiftKey: false, metaKey: false };
      for (const m of parts) {
        const k = { Ctrl: "ctrlKey", Control: "ctrlKey", Alt: "altKey", Shift: "shiftKey", Meta: "metaKey", Cmd: "metaKey", Command: "metaKey" }[m];
        if (!k) throw new Error(`Unsupported key modifier ${m}`);
        mods[k] = true;
      }
      const named = ["Enter", "Tab", "Backspace", "Delete", "Escape", "ArrowLeft", "ArrowUp", "ArrowRight", "ArrowDown", "Home", "End", "PageUp", "PageDown", "Space"];
      const char = /^[a-z0-9]$/i.test(name);
      if (!named.includes(name) && !char) throw new Error(`Unsupported key ${name}`);
      const key = name === "Space" ? " " : char && mods.shiftKey ? name.toUpperCase() : name;
      const code = char ? (/^\d$/.test(name) ? `Digit${name}` : `Key${name.toUpperCase()}`) : name;
      const { element, crossOrigin } = focusedDeep();
      if (crossOrigin) throw new Error("The focus is inside a frame of another website");
      const target = element || document.body;
      const doc = target.ownerDocument;
      const ev = (type) => target.dispatchEvent(new KeyboardEvent(type, { key, code, bubbles: true, cancelable: true, composed: true, ...mods }));
      const go = ev("keydown");
      const shortcut = mods.ctrlKey || mods.metaKey || mods.altKey;
      if (go && (char || name === "Space") && !shortcut) ev("keypress");
      // A dispatched key does nothing by itself; what a person's key would do
      // is done here, unless the page cancelled the key.
      if (go) {
        if (char && shortcut && (mods.ctrlKey || mods.metaKey) && name.toLowerCase() === "a") doc.execCommand("selectAll");
        else if ((char || name === "Space") && !shortcut && editable(target)) insert(target, key);
        else if (name === "Space" && target instanceof target.ownerDocument.defaultView.HTMLElement && /^(BUTTON|SUMMARY)$/.test(target.tagName)) target.click();
        else if (name === "Backspace" && editable(target)) doc.execCommand("delete");
        else if (name === "Delete" && editable(target)) doc.execCommand("forwardDelete");
        else if (name === "Enter") {
          if (isTextarea(target) || target?.isContentEditable) insert(target, "\n");
          else if (isInput(target) && target.form) target.form.requestSubmit();
          else if (target instanceof target.ownerDocument.defaultView.HTMLElement && /^(A|BUTTON|SUMMARY)$/.test(target.tagName)) target.click();
        } else if (name === "Tab") {
          const focusable = [];
          const collect = (root, depth) => {
            for (const e of root.querySelectorAll('iframe,frame,a[href],button,input,textarea,select,summary,[contenteditable="true"],[tabindex]')) {
              if (e.disabled || e.getAttribute("tabindex") === "-1" || !visible(e)) continue;
              if (/^(iframe|frame)$/.test(e.localName)) {
                const child = accessibleChild(e, depth);
                if (child) collect(child, depth + 1);
              } else focusable.push(e);
            }
          };
          collect(document, 0);
          const i = focusable.indexOf(target);
          const next = focusable[(i + (mods.shiftKey ? -1 : 1) + focusable.length) % focusable.length];
          if (next && next.ownerDocument !== doc) next.ownerDocument.defaultView.focus();
          next?.focus();
        }
      }
      ev("keyup");
      return { ok: true, trusted: false };
    }
    if (kind === "scroll") {
      const dx = Number(params.dx) || 0;
      const dy = Number(params.dy) || 0;
      let e = at(params.x, params.y);
      e.dispatchEvent(new WheelEvent("wheel", opts(e, params.x, params.y, { deltaX: dx, deltaY: dy, deltaMode: 0 })));
      // Chain through frame boundaries when a scroller reaches its edge.
      while (e) {
        const doc = e.ownerDocument;
        const style = getComputedStyle(e);
        const root = e === doc.scrollingElement;
        const left = e.scrollLeft;
        const top = e.scrollTop;
        const x = root || /(auto|scroll)/.test(style.overflowX) ? dx : 0;
        const y = root || /(auto|scroll)/.test(style.overflowY) ? dy : 0;
        if (x || y) e.scrollBy({ left: x, top: y, behavior: "instant" });
        if (left !== e.scrollLeft || top !== e.scrollTop) break;
        e = e.parentElement || e.getRootNode().host || doc.defaultView.frameElement;
      }
      return { ok: true, trusted: false };
    }
    if (kind === "drag") {
      const from = at(params.x, params.y);
      const transfer = new DataTransfer();
      move(from, params.x, params.y);
      pointer(from, "pointerdown", params.x, params.y, { button: 0, buttons: 1 });
      mouse(from, "mousedown", params.x, params.y, { button: 0, buttons: 1 });
      const dragging = from.draggable && from.dispatchEvent(new DragEvent("dragstart", opts(from, params.x, params.y, { dataTransfer: transfer })));
      let over = from;
      const steps = 8;
      for (let i = 1; i <= steps; i++) {
        const x = params.x + ((params.to_x - params.x) * i) / steps;
        const y = params.y + ((params.to_y - params.y) * i) / steps;
        over = at(x, y);
        pointer(over, "pointermove", x, y, { buttons: 1 });
        mouse(over, "mousemove", x, y, { buttons: 1 });
        if (dragging) over.dispatchEvent(new DragEvent("dragover", opts(over, x, y, { dataTransfer: transfer })));
      }
      if (dragging) {
        over.dispatchEvent(new DragEvent("drop", opts(over, params.to_x, params.to_y, { dataTransfer: transfer })));
        from.dispatchEvent(new DragEvent("dragend", opts(from, params.to_x, params.to_y, { dataTransfer: transfer })));
      }
      pointer(over, "pointerup", params.to_x, params.to_y, { button: 0 });
      mouse(over, "mouseup", params.to_x, params.to_y, { button: 0 });
      return { ok: true, trusted: false };
    }
    throw new Error("Unsupported input action");
  }

  if (action === "upload_file") {
    const e = element();
    if (!isInput(e) || e.type !== "file")
      throw new Error("upload_file needs the ref of a file input from snapshot");
    const bytes = Uint8Array.from(atob(params.base64), (c) => c.charCodeAt(0));
    const transfer = new DataTransfer();
    transfer.items.add(new File([bytes], params.filename, { type: params.mimeType }));
    e.files = transfer.files;
    e.dispatchEvent(new Event("input", { bubbles: true }));
    e.dispatchEvent(new Event("change", { bubbles: true }));
    return { filename: params.filename, bytes: bytes.length };
  }

  throw new Error("Unsupported page action");
}
