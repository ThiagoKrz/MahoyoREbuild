import assert from "node:assert/strict";
import test from "node:test";
import { MahoyoUI, newestSaveIndex, speakerOf } from "../../../web/app/js/mahoyo/ui.js";

function storageFor(t) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const data = new Map();
  const storage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  };
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete globalThis.localStorage;
  });
  return storage;
}

test("newestSaveIndex picks the most recent positive timestamp or -1", () => {
  assert.equal(newestSaveIndex([]), -1);
  assert.equal(newestSaveIndex([null, undefined, {}]), -1);
  assert.equal(newestSaveIndex([{ when: 100 }, null, { when: 500 }, { when: 300 }]), 2);
  assert.equal(newestSaveIndex([{ when: 900 }, { when: 900 }]), 0);
});

test("speakerOf maps known voice prefixes and falls back to Other (14)", () => {
  assert.equal(speakerOf("a1_0001"), 0);
  assert.equal(speakerOf("A4_1234"), 1);
  assert.equal(speakerOf("b9_0010"), 13);
  assert.equal(speakerOf("zz_9999"), 14);
  assert.equal(speakerOf(""), 14);
});

test("Archive hook prioritizes setArchiveHandler, then env.archive, extras.archive, and falls back to backlog", () => {
  const calls = [];
  const fake = {
    archiveHandler: null,
    env: {},
    extras: null,
    backlog: () => calls.push("backlog"),
  };

  MahoyoUI.prototype.openArchive.call(fake);
  assert.deepEqual(calls, ["backlog"]);

  fake.extras = { archive: () => calls.push("extras") };
  MahoyoUI.prototype.openArchive.call(fake);
  assert.deepEqual(calls, ["backlog", "extras"]);

  fake.env = { archive: () => calls.push("env") };
  MahoyoUI.prototype.openArchive.call(fake);
  assert.deepEqual(calls, ["backlog", "extras", "env"]);

  MahoyoUI.prototype.setArchiveHandler.call(fake, () => calls.push("handler"));
  MahoyoUI.prototype.openArchive.call(fake);
  assert.deepEqual(calls, ["backlog", "extras", "env", "handler"]);

  MahoyoUI.prototype.setArchiveHandler.call(fake, null);
  MahoyoUI.prototype.openArchive.call(fake);
  assert.deepEqual(calls, ["backlog", "extras", "env", "handler", "env"]);
});

test("seenSpeakers persists heard voices and unlocks portraits on cleared game", (t) => {
  storageFor(t);
  const fake = {
    seenSpeakers: new Set(),
    env: { cleared: () => false },
    text: { history: [{ voice: "a1_001" }, { voice: "a3_002" }, { text: "no voice" }] },
    markSpeakerSeen: MahoyoUI.prototype.markSpeakerSeen,
  };

  assert.equal(MahoyoUI.prototype.isSpeakerSeen.call(fake, 0), false);
  assert.equal(MahoyoUI.prototype.isSpeakerSeen.call(fake, 14), true);

  MahoyoUI.prototype.syncSeenSpeakers.call(fake);
  assert.equal(MahoyoUI.prototype.isSpeakerSeen.call(fake, 0), true);
  assert.equal(MahoyoUI.prototype.isSpeakerSeen.call(fake, 2), true);
  assert.equal(MahoyoUI.prototype.isSpeakerSeen.call(fake, 1), false);
  assert.deepEqual(JSON.parse(localStorage.getItem("mahoyo.speakers")), [0, 2]);

  fake.env.cleared = () => true;
  assert.equal(MahoyoUI.prototype.isSpeakerSeen.call(fake, 1), true);
});
