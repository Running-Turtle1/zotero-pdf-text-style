// Offline simulations of the Zotero 10 APIs used by the plugin.
"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const path = require("node:path");
const fs = require("node:fs");
const read = name => fs.readFileSync(path.join(__dirname,"..",name),"utf8");
const prefix = "extensions.zotero.pdfTextStyleZH.";
const defaults = {};
vm.runInNewContext(read("prefs.js"), {pref(k,v) { defaults[k] = v; }});
const flush = async () => { await new Promise(resolve => setImmediate(resolve)); };
const red = "#ff6666", blue = "#2ea8e5", green = "#5fb236", yellow = "#ffd400";

function fakeReader(type = "pdf") {
  const events = new Map();
  const win = {
    addEventListener(k, fn) { events.set(k, fn); },
    removeEventListener(k, fn) { if (events.get(k) === fn) events.delete(k); },
    fire(k, target) { events.get(k)?.({type:k, target}); }
  };
  const tool = { type:"text", size:14, color:yellow };
  const tools = {text:tool, pointer:{type:"pointer"}, highlight:{type:"highlight",color:yellow},
    ink:{type:"ink",color:blue,size:2}};
  const state = {tool:tools.pointer, selectedAnnotationIDs:["old"], annotations:[]};
  const core = {_state:state, _tools:tools, draws:0, _updateState(){ this.draws++; }};
  for (const k of ["_annotationManager", "setAnnotations", "setTool", "setSelectedAnnotations"]) {
    Object.defineProperty(core,k,{get(){ throw new Error("Forbidden access to "+k); }});
  }
  return {
    type, _iframeWindow:win, _initPromise:Promise.resolve(), _internalReader:core, events, state, tool, tools,
    addText(){ return {type:"text",color:tool.color,position:{fontSize:tool.size}}; }
  };
}

function host(readers = [], values = {}, paneReady = Promise.resolve()) {
  const prefs = {...defaults, ...values};
  const listeners = new Map(), observers = new Map(), panes = new Map(), timers = new Map();
  const errors = [], writes = [];
  let nextTimer = 0, clock = 0;
  const startTimer = (fn,ms,repeat) => {
    const id = ++nextTimer;
    timers.set(id,{fn,at:clock+ms,repeat:repeat?ms:0});
    return id;
  };
  function advance(ms) {
    const end = clock + ms;
    while (true) {
      const due = [...timers].filter(([,t]) => t.at<=end).sort((a,b) => a[1].at-b[1].at)[0];
      if (!due) break;
      const [id,t] = due;
      clock = t.at;
      if (t.repeat) t.at += t.repeat;
      else timers.delete(id);
      t.fn();
    }
    clock = end;
  }
  const Zotero = {
    logError(e) { errors.push(e.message); },
    Reader:{
      _readers:readers,
      registerEventListener(name,fn,id) {
        assert.equal(id,"test");
        assert.ok(!listeners.has(name));
        listeners.set(name,fn);
      },
      unregisterEventListener(name,fn){ assert.equal(listeners.get(name),fn); listeners.delete(name); }
    },
    Prefs:{
      get(key,global){ assert.equal(global,true);assert.ok(key in defaults);return prefs[key]; },
      set(key,value,global){
        assert.equal(global,true);assert.ok(key in defaults);assert.equal(typeof value,"string");
        prefs[key]=value;writes.push([key,value]);
        for(const o of observers.values()) if(o.key===key)o.fn();
      },
      registerObserver(key,fn,global){ assert.equal(global,true);
        const id=Symbol();observers.set(id,{key,fn});return id; },
      unregisterObserver(id){ observers.delete(id); }
    },
    PreferencePanes:{
      async register(opt){
        assert.equal(opt.pluginID,"test");assert.equal(opt.src,"preferences.xhtml");
        await paneReady;panes.set(opt.id,opt);return opt.id;
      },
      unregister(id){ panes.delete(id); }
    }
  };
  const ctx = vm.createContext({Zotero, setTimeout:(fn,ms)=>startTimer(fn,ms,false),
    clearTimeout:id=>timers.delete(id), setInterval:(fn,ms)=>startTimer(fn,ms,true),
    clearInterval:id=>timers.delete(id)});
  vm.runInContext(read("bootstrap.js"),ctx);
  return {
    start(){ctx.startup({id:"test"});}, stop(){ctx.shutdown();}, prefs, writes, errors, panes, timers,
    advance, listeners, observers, readers, change(k,v){Zotero.Prefs.set(prefix+k,v,true);},
    emit(reader,kind="renderToolbar",params={}){listeners.get(kind)?.({reader,params});},
    add(reader){readers.push(reader);this.emit(reader);},
    menu(r,ids=["old"]){ this.emit(r,"createAnnotationContextMenu",{ids}); },
    clean(){
      assert.deepEqual(errors,[]);
      assert.equal(panes.size+timers.size+listeners.size+observers.size,0);
      assert.ok(readers.every(r=>r.events.size===0));
    }
  };
}
const target = (type="button") => ({type,closest:s=>s===".context-menu" || s===type});
const style = r => [r.tool.color,r.tool.size];
const fresh = async (...readers) => {const h=host(readers);h.start();await flush();return h;};
const annotation = (color=yellow,size=14) => ({id:"old",type:"text",color,position:{fontSize:size}});
test("first install applies red 10, preserves selections and opens a settings pane",async()=>{
  const r=fakeReader(), h=await fresh(r);
  assert.deepEqual(style(r),[red,10]);assert.deepEqual(r.state.selectedAnnotationIDs,["old"]);
  assert.equal(r.state.tool,r.tools.pointer);assert.equal(h.panes.size,1);
  assert.equal(h.prefs[prefix+"mode"],"last");h.stop();h.clean();
});
test("separate toolbar changes carry across tabs and future text insertions",async()=>{
  const a=fakeReader(), b=fakeReader(), h=await fresh(a,b);
  const old=b.addText();
  a.tool.color=blue;h.advance(260);a.tool.size=8;h.advance(260);
  assert.deepEqual(style(b),[blue,8]);assert.deepEqual(b.addText(),{type:"text",color:blue,position:{fontSize:8}});
  assert.deepEqual(old,{type:"text",color:red,position:{fontSize:10}});
  const c=fakeReader();h.add(c);await flush();assert.deepEqual(style(c),[blue,8]);h.stop();h.clean();
});
test("same-device restart reloads both settings",async()=>{
  const a=fakeReader(), h=await fresh(a);
  Object.assign(a.tool,{size:6,color:green});h.advance(300);h.stop();h.clean();
  const b=fakeReader(), k=host([b],h.prefs);k.start();await flush();assert.deepEqual(style(b),[green,6]);
  k.stop();k.clean();
});
test("new tab opened before next timer picks up previous change",async()=>{
  const a=fakeReader(), h=await fresh(a), b=fakeReader();
  a.tool.size=12;h.add(b);await flush();assert.equal(b.tool.size,12);h.stop();h.clean();
});
test("pagehide, blur and shutdown flush pending toolbar choices",async()=>{
  for(const name of ["blur","pagehide","shutdown"]){
    const a=fakeReader(), h=await fresh(a);a.tool.color=green;
    if(name!=="shutdown"){a._iframeWindow.fire(name);assert.equal(h.prefs[prefix+"color"],green);}
    h.stop();assert.equal(h.prefs[prefix+"color"],green);h.clean();
  }
});
test("idle readers write no preferences and do not redraw",async()=>{
  const a=fakeReader(), h=await fresh(a);h.advance(60000);
  assert.equal(h.writes.length,0);assert.equal(a._internalReader.draws,0);
  a.tool.size=8;h.advance(60000);assert.equal(h.writes.length,1);h.stop();h.clean();
});
test("editing a text box color changes only the next text color",async()=>{
  const a=fakeReader(), b=fakeReader(),h=await fresh(a,b);
  a.state.annotations=[annotation()];h.menu(a);
  a._iframeWindow.fire("click",target());a.state.annotations=[annotation(blue)];
  h.advance(50);assert.deepEqual(style(a),[blue,10]);assert.deepEqual(style(b),[blue,10]);h.stop();h.clean();
});
test("slider learns committed size after the 300 ms reader debounce",async()=>{
  const a=fakeReader(), h=await fresh(a);a.state.annotations=[annotation()];h.menu(a);
  a._iframeWindow.fire("input",target("range"));h.advance(150);a._iframeWindow.fire("input",target("range"));
  h.advance(301);a.state.annotations=[annotation(yellow,8)];h.advance(100);
  assert.deepEqual(style(a),[red,8]);assert.equal(h.writes.length,1);h.stop();h.clean();
});
test("color and size can change in the same menu session",async()=>{
  const a=fakeReader(), h=await fresh(a);a.state.annotations=[annotation()];h.menu(a);
  a._iframeWindow.fire("input",target("range"));h.advance(310);
  a.state.annotations=[annotation(yellow,6)];a._iframeWindow.fire("click",target());
  a.state.annotations=[annotation(blue,6)];h.advance(100);assert.deepEqual(style(a),[blue,6]);h.stop();h.clean();
});
test("opening, selecting or dismissing a box never changes defaults",async()=>{
  const a=fakeReader(), h=await fresh(a);a.state.annotations=[annotation()];h.menu(a);
  a._iframeWindow.fire("click",{closest:()=>false});h.advance(1000);
  a._iframeWindow.fire("click",target());h.advance(1000);
  assert.equal(h.writes.length,0);assert.deepEqual(style(a),[red,10]);h.stop();h.clean();
});
test("ignore non-text, multi-selection, read-only and unrelated menus",async()=>{
  const a=fakeReader(),h=await fresh(a);
  for(const kind of ["note","image","highlight","ink","underline","multiple","readonly","toolbar"]){
    const obj=annotation();if(kind==="readonly")obj.readOnly=true;
    if(!["multiple","readonly","toolbar"].includes(kind))obj.type=kind;
    a.state.annotations=[obj];h.menu(a,kind==="multiple"?["old","other"]:["old"]);
    if(kind==="toolbar")h.emit(a,"createColorContextMenu");
    a._iframeWindow.fire("click",target());obj.color=blue;h.advance(500);
  }
  assert.equal(h.writes.length,0);h.stop();h.clean();
});
test("deleting a box before the deferred check is harmless",async()=>{
  const a=fakeReader(),h=await fresh(a);a.state.annotations=[annotation()];h.menu(a);
  a._iframeWindow.fire("input",target("range"));a.state.annotations=[];h.advance(500);
  assert.equal(h.writes.length,0);h.stop();h.clean();
});
test("fixed mode preserves per-document changes and original defaults",async()=>{
  const a=fakeReader(), b=fakeReader(),h=await fresh(a,b);h.change("mode","fixed");
  a.tool.color=blue;a.tool.size=6;h.advance(500);h.emit(a);await flush();
  const c=fakeReader();h.add(c);await flush();assert.deepEqual(style(a),[blue,6]);
  assert.deepEqual(style(b),[red,10]);assert.deepEqual(style(c),[red,10]);
  h.change("mode","last");assert.deepEqual(style(a),[red,10]);h.stop();h.clean();
});
test("switching mode cancels queued box edits",async()=>{
  const a=fakeReader(), h=await fresh(a);a.state.annotations=[annotation()];h.menu(a);
  a._iframeWindow.fire("input",target("range"));h.change("mode","fixed");h.change("mode","last");
  a.state.annotations=[annotation(blue,6)];h.advance(600);assert.deepEqual(style(a),[red,10]);h.stop();h.clean();
});
test("upgrading from 1.0.0 preserves saved starting values",async()=>{
  const a=fakeReader(),h=host([a],{[prefix+"color"]:green,[prefix+"size"]:"8"});
  h.start();await flush();assert.deepEqual(style(a),[green,8]);h.stop();h.clean();
});
test("valid choices match the settings pane and all 126 combinations work",async()=>{
  const a=fakeReader(), b=fakeReader(), h=await fresh(a,b);
  const opts=[...read("preferences.xhtml").matchAll(/option value="([^"]+)"/g)].map(m=>m[1]);
  const colors=opts.filter(v=>v.startsWith("#")), sizes=opts.filter(v=>Number(v));
  assert.equal(colors.length,9);assert.equal(sizes.length,14);
  for (const c of colors) for (const s of sizes) {
    a.tool.color=c;a.tool.size=Number(s);h.advance(250);
    assert.deepEqual(style(b),[c,Number(s)]);
  }
  h.stop();h.clean();
});
test("invalid preferences and out-of-palette tool values do not propagate",async()=>{
  const a=fakeReader(),b=fakeReader(),h=await fresh(a,b);
  h.change("size","bad");h.change("color","unknown");
  assert.deepEqual(style(a),[red,10]);a.tool.size=900;a.tool.color="#abcd";h.advance(1000);
  assert.deepEqual(style(b),[red,10]);h.stop();h.clean();
});
test("active tool refresh does not deselect or modify annotations",async()=>{
  const a=fakeReader();a.state.tool=a.tool;a.state.annotations=Object.freeze([Object.freeze(annotation())]);
  const h=await fresh(a);h.change("color",green);assert.equal(a._internalReader.draws,2);
  assert.deepEqual(a.state.selectedAnnotationIDs,["old"]);assert.equal(a.state.annotations[0].color,yellow);
  h.stop();assert.equal(a._internalReader.draws,3);h.clean();
});
test("EPUB, snapshots, highlights and ink are unaffected",async()=>{
  const a=fakeReader("epub"),b=fakeReader("snapshot"),c=fakeReader(),h=await fresh(a,b,c);
  c.tool.color=green;h.advance(500);assert.deepEqual(style(a),[yellow,14]);assert.deepEqual(style(b),[yellow,14]);
  assert.equal(c.tools.highlight.color,yellow);assert.equal(c.tools.ink.size,2);h.stop();h.clean();
});
test("delayed initialization uses the most recent setting",async()=>{
  const a=fakeReader();let ready;a._initPromise=new Promise(r=>{ready=r;});
  const h=await fresh(a);h.change("size","18");h.emit(a);assert.equal(a.tool.size,14);
  ready();await flush();assert.equal(a.tool.size,18);h.stop();h.clean();
});
test("disable during reader and pane initialization leaves no watchers",async()=>{
  const a=fakeReader();let ready;a._initPromise=new Promise(r=>{ready=r;});
  const h=host([a],{},a._initPromise);h.start();h.stop();ready();await flush();
  assert.deepEqual(style(a),[yellow,14]);h.clean();
});
test("recreated reader replaces old listeners and restores new original values on disable",async()=>{
  const a=fakeReader(),h=await fresh(a);const old=a.events;Object.assign(a,fakeReader());
  h.emit(a);await flush();assert.equal(old.size,0);assert.deepEqual(style(a),[red,10]);
  h.stop();assert.deepEqual(style(a),[yellow,14]);h.clean();
});
test("duplicate startup and shutdown do not leak listeners or timers",async()=>{
  const a=fakeReader(),h=await fresh(a);h.start();h.emit(a);await flush();
  assert.equal(h.timers.size,1);h.stop();h.stop();h.clean();h.start();await flush();h.stop();h.clean();
});
test("skip closed tabs and handle unsupported internals without mutation",async()=>{
  const a=fakeReader(),b=fakeReader();a._isTabClosed=true;delete b._internalReader._tools.text;
  const h=await fresh(a,b);assert.deepEqual(style(a),[yellow,14]);
  assert.match(h.errors.pop(),/unsupported/);h.stop();h.clean();
});
