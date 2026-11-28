// Bind touch gestures to the existing story actions. Menus and normal taps keep their own click handling.
import { StoryTouch, TOUCH, touchFirst } from "../touch.js";

export function installStoryTouch({ stage, surface, active, panelOpen, swipe, fast, hide, win = window }) {
  if (!touchFirst(win)) return;
  surface.style.touchAction = "none";

  const gesture = new StoryTouch();
  let timer, claimed = false, blockUntil = -Infinity;

  const clearHold = () => win.clearTimeout(timer);
  function cancel() {
    clearHold();
    if (gesture.cancel() === "hold-end") fast(false);
    claimed = false;
  }

  stage.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "touch") return;
    if (e.isPrimary) blockUntil = -Infinity;
    if (!active() || e.target.closest?.("#ui, #sysui")) { cancel(); return; }
    if (e.isPrimary && gesture.busy) cancel();
    const fresh = !gesture.busy;
    gesture.down(e.pointerId, e.clientX, e.clientY, e.timeStamp);
    if (!fresh) {
      clearHold();
      claimed = true;
      return;
    }
    claimed = false;
    if (panelOpen()) return;
    timer = win.setTimeout(() => {
      if (!active() || panelOpen() || !gesture.held(e.timeStamp + TOUCH.hold)) return;
      claimed = true;
      fast(true);
    }, TOUCH.hold);
  }, true);

  stage.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "touch" || !gesture.busy) return;
    const direction = gesture.move(e.pointerId, e.clientX, e.clientY);
    if (gesture.moved || direction) clearHold();
    if (!direction) return;
    claimed = true;
    if (active() && (direction === "up" || direction === "down")) swipe(direction);
  }, true);

  function lift(e) {
    if (e.pointerType !== "touch" || !gesture.busy) return;
    if (claimed || gesture.moved) blockUntil = e.timeStamp + TOUCH.after;
    if (e.type === "pointercancel") { cancel(); return; }
    const result = gesture.up(e.pointerId, e.timeStamp);
    if (result === "hold-end") fast(false);
    if (gesture.busy) return;
    clearHold();
    if (result === "two" && active() && !panelOpen()) hide();
    claimed = false;
  }
  stage.addEventListener("pointerup", lift, true);
  stage.addEventListener("pointercancel", lift, true);
  win.addEventListener("blur", cancel);

  // Some browsers dispatch a compatibility mouse event after a touch sequence.
  function fromTouch(e) {
    return e.pointerType === "touch" ||
      (!e.pointerType && e.detail > 0 && e.sourceCapabilities?.firesTouchEvents !== false);
  }
  stage.addEventListener("click", (e) => {
    if (e.timeStamp > blockUntil || !fromTouch(e)) return;
    blockUntil = -Infinity;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
  stage.addEventListener("contextmenu", (e) => {
    if (!gesture.busy || (e.pointerType && e.pointerType !== "touch") || e.sourceCapabilities?.firesTouchEvents === false) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
}
