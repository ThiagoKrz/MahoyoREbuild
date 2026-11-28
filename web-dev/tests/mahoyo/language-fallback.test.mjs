import assert from "node:assert/strict";
import test from "node:test";

const rel = "ui/atlas.json";
const base = { shared: { size: [12, 10] }, label: { size: [20, 10] } };
const lowerLayer = { label: { size: [25, 10] } };
const optionalLayer = { label: { size: [28, 10] } };

globalThis.location = { hostname: "mahoyo.desktop", reload() { assert.fail("An optional atlas must not reload the app"); } };
globalThis.localStorage = { getItem: (key) => key === "tsuki.lang" ? "zh-TW" : null };
const routes = new Map([
  ["/assets/ja/index.json", () => Response.json({ files: [rel] })],
  ["/assets/zt/index.json", () => Response.json({ files: [rel] })],
  ["/assets/ui/atlas.json", () => Response.json(base)],
  ["/assets/ja/ui/atlas.json", () => Response.json(lowerLayer)],
  ["/assets/zt/ui/atlas.json", () => new Response("{", { status: 200 })],
]);
globalThis.fetch = async (path) => routes.get(path)?.() ?? new Response(null, { status: 404 });

const { LANG, chooseLang, chosenLang, langOf, langReady, loadLayeredJson } = await import("../../../web/app/js/lang.js");
await langReady;
const { MahoyoUI } = await import("../../../web/app/js/mahoyo/ui.js");
globalThis.document = { getElementById: () => null };

test("locale tags and internal codes respect URL, saved and device preferences", () => {
  const nav = { languages: ["no-NO", "zh-CN", "zh-TW"] };
  assert.equal(LANG, "zt");
  assert.equal(langOf("?lang=zh-Hans", { getItem: () => "zh-TW" }, false, nav), "zc");
  assert.equal(langOf("?lang=zt", { getItem: () => "en" }, false, nav), "zt");
  assert.equal(langOf("?lang=unknown", { getItem: () => "zh_TW" }, false, nav), "zt");
  assert.equal(langOf("?lang=zh-CN", { getItem: () => "zh-TW" }, "desktop", nav), "zt");
  assert.equal(langOf("", { getItem: () => { throw Error("Storage unavailable"); } }, false, nav), "zc");
  let saved;
  const storage = { setItem(key, value) { assert.equal(key, "tsuki.lang"); saved = value; }, getItem: () => saved };
  assert.equal(chooseLang("zh_Hans", storage), true);
  assert.equal(saved, "zc");
  assert.equal(chosenLang(storage), "zc");
  assert.equal(chooseLang("unknown", storage), false);
  assert.equal(saved, "zc");
});

test("the UI bootstrap still uses lower atlas layers when the active atlas is invalid", async () => {
  const calls = [];
  class StartupProbe extends MahoyoUI {
    buildModePanel() { calls.push("mode"); }
    marks() { calls.push("marks"); }
    preload() { calls.push("preload"); }
  }
  const ui = new StartupProbe({});
  await ui.ready;
  assert.deepEqual(calls, ["mode", "marks", "preload"]);
  assert.deepEqual({ ...ui.atlas }, { ...base, ...lowerLayer });
});

test("optional HTTP and network failures leave lower entries intact", async () => {
  const fetchLayer = async (path) => {
    if (path === "/assets/ui/atlas.json") return Response.json(base);
    if (path === "/assets/ja/ui/atlas.json") throw Error("Offline");
    return new Response('{"label":{}}', { status: 404 });
  };
  assert.deepEqual({ ...await loadLayeredJson(rel, fetchLayer) }, base);
});

test("valid overlays win in order, and the shared table stays required", async () => {
  const fetchLayer = async (path) => {
    if (path === "/assets/ui/atlas.json") return Response.json(base);
    if (path === "/assets/ja/ui/atlas.json") return Response.json(lowerLayer);
    return Response.json(optionalLayer);
  };
  assert.deepEqual({ ...await loadLayeredJson(rel, fetchLayer) }, { ...base, ...optionalLayer });
  await assert.rejects(loadLayeredJson(rel, async () => new Response(null, { status: 503 })), /HTTP 503/);
  await assert.rejects(loadLayeredJson(rel, async () => Response.json([])), /Expected a JSON object/);
});
