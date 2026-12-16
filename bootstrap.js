/* global Zotero, setInterval, clearInterval, setTimeout, clearTimeout */
/* Adapted from RuochenProGH/Zotero-Text-Defaults 1.1.1 (CC0). See CREDITS.txt. */
"use strict";

const PREFIX = "extensions.zotero.pdfTextStyleZH.";
const SIZES = [6, 8, 10, 12, 14, 18, 24, 36, 48, 64, 72, 96, 144, 192];
const COLORS = ["#ff6666", "#f19837", "#ffd400", "#5fb236", "#2ea8e5",
                "#a28ae5", "#e56eee", "#aaaaaa", "#000000"];
const FIELDS = ["color", "size"];
let session = null;

function valid(key, value) {
  return key === "size" ? SIZES.includes(value) : COLORS.includes(value);
}

function readStyle() {
  const size = Number(Zotero.Prefs.get(PREFIX + "size", true));
  const color = String(Zotero.Prefs.get(PREFIX + "color", true)).toLowerCase();
  return {
    size: valid("size", size) ? size : 10,
    color: valid("color", color) ? color : "#ff6666",
    mode: Zotero.Prefs.get(PREFIX + "mode", true) === "fixed" ? "fixed" : "last"
  };
}

function refresh(record) {
  // Calling setTool would change the selection. The text tool is shared by both views.
  if (record.internal._state.tool === record.tool) record.internal._updateState();
}

function isLive(reader, record) {
  return record && !reader._isTabClosed && !reader._isUninitialized
    && reader._internalReader === record.internal && record.internal._tools.text === record.tool;
}

function eachRecord(current, fn) {
  for (const reader of Zotero.Reader._readers) {
    try {
      const record = current.records.get(reader);
      if (isLive(reader, record)) fn(record);
    }
    catch (error) { Zotero.logError(error); }
  }
}

function applyStyle(record, style, fields) {
  let changed = false;
  for (const key of fields) {
    if (record.tool[key] !== style[key]) {
      record.tool[key] = style[key];
      changed = true;
    }
    record.seen[key] = style[key];
  }
  if (changed) refresh(record);
}

function updateFromPrefs(current) {
  if (!current.active || current.writing) return;
  const next = readStyle();
  const modeChanged = current.style.mode !== next.mode;
  const fields = FIELDS.filter(key => modeChanged || current.style[key] !== next[key]);
  current.style = next;
  if (!fields.length) return;
  eachRecord(current, record => {
    if (modeChanged) resetMenu(record);
    applyStyle(record, next, fields);
  });
}

function remember(current, patch) {
  if (!current.active || current.style.mode !== "last" || current.writing) return;
  current.writing = true;
  try {
    for (const key of FIELDS) {
      if (valid(key, patch[key]) && patch[key] !== current.style[key]) {
        Zotero.Prefs.set(PREFIX + key, String(patch[key]), true);
      }
    }
  }
  finally {
    current.writing = false;
    updateFromPrefs(current);
  }
}

// Read only the two style properties. No key capture or changes to reader methods.
// This also handles keyboard shortcuts and Zotero's delayed toolbar slider updates.
function sample(current, record) {
  if (!current.active || current.style.mode !== "last" || current.writing) return;
  const patch = {};
  for (const key of FIELDS) {
    const value = record.tool[key];
    if (value !== record.seen[key] && valid(key, value)) patch[key] = value;
  }
  if (patch.color || patch.size) remember(current, patch);
}

// A right-click on a single text box has its own menu. Only learn the property
// explicitly changed there. Opening a menu, selecting a box, or simply reading
// a previously annotated PDF must not teach the plugin an old style.
function boxStyle(record, id) {
  const annotations = record.internal._state.annotations;
  const box = annotations?.find(a => a.id === id);
  if (!box || box.type !== "text" || box.readOnly || record.internal._state.readOnly) return null;
  return { color: box.color, size: box.position?.fontSize };
}

function resetMenu(record) {
  record.boxID = null;
  for (const timer of record.timers.values()) clearTimeout(timer);
  record.timers.clear();
}

function watchMenu(current, reader, record, event) {
  if (!current.active || current.style.mode !== "last" || !record.boxID) return;
  const el = event.target;
  if (!el?.closest?.(".context-menu")) return;
  const key = event.type === "input" ? "size" : "color";
  if (key === "size" ? el.type !== "range" : !el.closest("button")) return;
  const id = record.boxID;
  const before = boxStyle(record, id);
  if (!before) return;

  // Zotero queues color commands and debounces the size slider by 300 ms.
  // Compare with the actual result, never infer a color from button order.
  if (record.timers.has(key)) clearTimeout(record.timers.get(key));
  const check = () => {
    record.timers.delete(key);
    try {
      if (!current.active || !isLive(reader, record) || current.style.mode !== "last") return;
      const after = boxStyle(record, id);
      if (after && before[key] !== after[key]) remember(current, { [key]: after[key] });
    }
    catch (error) { Zotero.logError(error); }
  };
  record.timers.set(key, setTimeout(check, key === "size" ? 380 : 40));
}

function listen(current, reader, record) {
  const win = reader._iframeWindow;
  if (!win?.addEventListener) return;
  const observe = event => {
    try { watchMenu(current, reader, record, event); }
    catch (error) { Zotero.logError(error); }
  };
  const flush = () => {
    try { if (isLive(reader, record)) sample(current, record); }
    catch (error) { Zotero.logError(error); }
  };
  // Blur/pagehide close the interval between selecting a color and leaving a tab.
  const listeners = [["click", observe], ["input", observe], ["blur", flush], ["pagehide", flush]];
  record.detach = () => {
    for (const [name, fn] of listeners) win.removeEventListener(name, fn, true);
  };
  for (const [name, fn] of listeners) win.addEventListener(name, fn, true);
}

async function prepare(reader, current) {
  if (!current.active || reader?.type !== "pdf" || current.pending.has(reader)) return;
  current.pending.add(reader);
  try {
    await reader._initPromise;
    if (!current.active || reader._isUninitialized || reader._isTabClosed) return;
    const internal = reader._internalReader;
    const tool = internal?._tools?.text;
    if (!tool || !Number.isFinite(tool.size) || typeof tool.color !== "string"
        || !internal._state || typeof internal._updateState !== "function") {
      throw new Error("PDF Text Style: unsupported Zotero reader internals");
    }
    const previous = current.records.get(reader);
    if (isLive(reader, previous)) {
      sample(current, previous);
      return;
    }
    if (previous) {
      resetMenu(previous);
      previous.detach?.();
    }
    const record = {
      internal, tool, previous: { size: tool.size, color: tool.color }, seen: {},
      timers: new Map(), boxID: null
    };
    current.records.set(reader, record);
    applyStyle(record, current.style, FIELDS);
    listen(current, reader, record);
  }
  catch (error) {
    if (current.active && !reader._isUninitialized && !reader._isTabClosed) Zotero.logError(error);
  }
  finally { current.pending.delete(reader); }
}

function startup({ id }) {
  if (session) return;
  const current = {
    active: true, writing: false, style: readStyle(), pending: new WeakSet(),
    records: new WeakMap(), observers: [], paneID: null, listeners: new Map()
  };
  session = current;
  for (const key of [...FIELDS, "mode"]) {
    current.observers.push(Zotero.Prefs.registerObserver(PREFIX + key, () => updateFromPrefs(current), true));
  }
  void Zotero.PreferencePanes.register({
    pluginID: id, id: "pdf-text-style-zh-preferences", label: "PDF 文字样式",
    src: "preferences.xhtml", stylesheets: ["style.css"],
    image: "chrome://zotero/skin/20/universal/cog.svg"
  }).then(paneID => {
    if (current.active) current.paneID = paneID;
    else Zotero.PreferencePanes.unregister(paneID);
  }).catch(err => Zotero.logError(err));

  const sampleAll = () => {
    if (current.active && current.style.mode === "last") eachRecord(current, r => sample(current, r));
  };
  current.listeners.set("renderToolbar", ({ reader }) => {
    if (reader?.type !== "pdf") return;
    if (!current.records.has(reader)) sampleAll();
    void prepare(reader, current);
  });
  for (const name of ["createColorContextMenu", "createAnnotationContextMenu",
                      "createViewContextMenu", "createThumbnailContextMenu", "createSelectorContextMenu"]) {
    current.listeners.set(name, ({ reader, params }) => {
      const record = current.records.get(reader);
      if (!record) return;
      const ids = name === "createAnnotationContextMenu" ? params?.ids : null;
      record.boxID = ids?.length === 1 ? ids[0] : null;
    });
  }
  for (const [name, handler] of current.listeners) Zotero.Reader.registerEventListener(name, handler, id);
  for (const reader of Zotero.Reader._readers) void prepare(reader, current);
  current.timer = setInterval(sampleAll, 250);
}

function shutdown() {
  const current = session;
  if (!current) return;
  clearInterval(current.timer);
  eachRecord(current, record => sample(current, record));
  current.active = false;
  session = null;
  for (const symbol of current.observers) Zotero.Prefs.unregisterObserver(symbol);
  if (current.paneID) Zotero.PreferencePanes.unregister(current.paneID);
  for (const [name, handler] of current.listeners) Zotero.Reader.unregisterEventListener(name, handler);
  for (const reader of Zotero.Reader._readers) {
    const record = current.records.get(reader);
    if (!record) continue;
    resetMenu(record);
    try {
      record.detach?.();
      if (!isLive(reader, record)) continue;
      let changed = false;
      for (const key of FIELDS) {
        if (record.tool[key] !== record.seen[key]) continue;
        record.tool[key] = record.previous[key];
        changed = true;
      }
      if (changed) refresh(record);
    }
    catch (error) { Zotero.logError(error); }
  }
}

function install() {}
function uninstall() {}
