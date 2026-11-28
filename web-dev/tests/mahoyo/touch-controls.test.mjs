import test from "node:test";
import assert from "node:assert/strict";
import { installStoryTouch } from "../../../web/app/js/mahoyo/touch.js";

function setup(query = "?touch=1") {
  const stage = new EventTarget(), win = new EventTarget();
  const surface = { style: {} }, actions = [];
  let panel = false, story = true, timers = new Map(), id = 0;
  win.location = { search: query };
  win.setTimeout = (fn) => { timers.set(++id, fn); return id; };
  win.clearTimeout = (n) => timers.delete(n);
  installStoryTouch({ stage, surface, win, active: () => story, panelOpen: () => panel,
    swipe: (d) => actions.push(d), fast: (on) => actions.push(on ? "fast" : "release"), hide: () => actions.push("hide") });
  stage.addEventListener("click", () => actions.push("click"));
  stage.addEventListener("contextmenu", () => actions.push("menu"));
  function send(type, timeStamp, opts) {
    const event = new Event(type, { cancelable: true });
    for (const [key, value] of Object.entries({
      pointerType: "touch", pointerId: 1, isPrimary: true, clientX: 30, clientY: 40, detail: 1, timeStamp, ...opts,
    })) Object.defineProperty(event, key, { value });
    return stage.dispatchEvent(event);
  }
  return {
    actions, surface, send, blur: () => win.dispatchEvent(new Event("blur")),
    makeInactive: () => { story = false; }, openPanel: () => { panel = true; },
    hold: () => { const ready = [...timers.values()]; timers = new Map(); ready.forEach((fn) => fn()); },
  };
}

test("tap passes through and desktop input leaves touch handling disabled", () => {
  const touch = setup();
  assert.equal(touch.surface.style.touchAction, "none");
  touch.send("pointerdown", 20);
  touch.send("pointerup", 50);
  assert.equal(touch.send("click", 60), true);
  assert.deepEqual(touch.actions, ["click"]);

  const desktop = setup("?touch=0");
  desktop.send("pointerdown", 20);
  desktop.hold();
  assert.equal(desktop.surface.style.touchAction, undefined);
  assert.deepEqual(desktop.actions, []);
});

test("swipes use the existing panel and log actions and do not advance the story", () => {
  const touch = setup();
  for (const [y, start] of [[105, 20], [-10, 100]]) {
    touch.send("pointerdown", start);
    touch.send("pointermove", start + 5, { clientY: y });
    touch.send("pointerup", start + 10);
    assert.equal(touch.send("click", start + 15), false);
  }
  assert.deepEqual(touch.actions, ["down", "up"]);
});

test("hold ends when the first finger lifts even if an extra finger is still down", () => {
  const touch = setup();
  touch.send("pointerdown", 0);
  touch.hold();
  assert.equal(touch.send("contextmenu", 500), false);
  touch.send("pointerdown", 520, { pointerId: 2, isPrimary: false });
  touch.send("pointerup", 550);
  assert.deepEqual(touch.actions, ["fast", "release"]);
  touch.send("pointerup", 560, { pointerId: 2, isPrimary: false });
  assert.equal(touch.send("click", 570), false);
  assert.equal(touch.send("click", 580, { pointerType: "mouse" }), true);
  assert.deepEqual(touch.actions, ["fast", "release", "click"]);
});

test("two fingers toggle the text, and a subsequent keyboard click still works", () => {
  const touch = setup();
  touch.send("pointerdown", 10);
  touch.send("pointerdown", 20, { pointerId: 2, isPrimary: false });
  touch.hold();
  touch.send("pointerup", 24);
  touch.send("pointerup", 27, { pointerId: 2, isPrimary: false });
  assert.equal(touch.send("click", 28, { pointerType: "", detail: 0 }), true);
  assert.equal(touch.send("click", 29, { pointerType: "" }), false);
  assert.deepEqual(touch.actions, ["hide", "click"]);
});

test("cancel, blur, and the active menu do not leave fast-forward held", () => {
  const touch = setup();
  touch.send("pointerdown", 10);
  touch.hold();
  touch.send("pointercancel", 450);
  touch.send("pointerdown", 500);
  touch.hold();
  touch.blur();
  touch.openPanel();
  touch.send("pointerdown", 1000);
  touch.hold();
  touch.send("pointerup", 1500);
  touch.makeInactive();
  touch.send("pointerdown", 1510);
  touch.send("pointermove", 1515, { clientY: 120 });
  assert.deepEqual(touch.actions, ["fast", "release", "fast", "release"]);
});
