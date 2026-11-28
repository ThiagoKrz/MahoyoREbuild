// Runs the Mahoyo interpreter on a single path from the default entry of each script.
// Use tests/mahoyo/assets.test.mjs to check asset references in branches this run never takes.
import { FlowProgress } from "./flowchart-model.js";
import { Unlocks } from "./unlocks.js";

const STEP_LIMIT = 200_000;

export async function run(vm, log) {
  // Neither initialization nor the run should write to the player's saved progress.
  vm.saveGlobals = vm.saveRead = vm.saveReadSoon = () => {};
  vm.flow = new FlowProgress(null);
  vm.unlocks = new Unlocks(null);
  vm.audio.ctx = null;
  vm.gfx.load = async () => ({ tex: null, w: 2, h: 2, nw: 2, nh: 2 });

  const stats = { scripts: 0, ops: 0, choices: 0, loops: 0, fetchRetries: 0 };
  const problems = {
    unknown: Object.create(null), warnings: Object.create(null), errors: Object.create(null), retries: Object.create(null),
  };
  let script = "init", pc = null;
  const note = (kind, message) => {
    const group = problems[kind], entry = group[message];
    if (entry) entry.count++;
    else group[message] = { script, pc, count: 1 };
  };
  const warn = console.warn, error = console.error;
  console.warn = (...a) => note("warnings", a.map(String).join(" "));
  console.error = (...a) => note("errors", a.map(String).join(" "));
  vm.warn = (op) => note("warnings", `not implemented: ${op}`);
  vm.onChoice = async () => { stats.choices++; return 0; };
  // A brief localhost connection reset can reject fetch before any HTTP response. Retry only asset GETs,
  // leaving HTTP responses, JSON parsing and interpreter errors to their normal reporting.
  const fetchOnce = globalThis.fetch;
  globalThis.fetch = async (resource, options) => {
    try { return await fetchOnce(resource, options); }
    catch (e) {
      if (!(e instanceof TypeError) || typeof resource !== "string" || !resource.startsWith("/assets/") || (options?.method && options.method !== "GET")) throw e;
      stats.fetchRetries++;
      note("retries", resource);
      await new Promise((resolve) => setTimeout(resolve, 50));
      return fetchOnce(resource, options);
    }
  };
  try {
    await vm.init();
    for (const [index, name] of vm.index.names.entries()) {
      script = name;
      pc = null;
      try {
        vm.stop();
        vm.clearAnimations();
        vm.vars = {};
        vm.globals = {};
        vm.read?.fill(0);
        vm.readBlocks.fill(0);
        vm.nextScript = null;
        vm.nextLabel = "";
        vm.selRows = [];
        vm.layers.clear();
        vm.pending.clear();
        vm.removed.clear();
        vm.ghosts.clear();
        vm.trail = [];
        vm.savePoint = null;
        vm.startPoint = null;
        vm.scenePoints = [];
        vm.text.clear();
        vm.text.pagePending = false;
        vm.skip = vm.forceSkip = true;
        vm.skipPaced = false;
        await vm.enter(index);
        const start = vm.script;
        stats.scripts++;
        for (const [i, [op]] of start.ops.entries()) {
          if (typeof vm[`op_${op}`] !== "function") { pc = i; note("unknown", op); }
        }
        let steps = 0;
        while (vm.script === start && vm.pc < start.ops.length && steps < STEP_LIMIT) {
          pc = vm.pc++;
          const [op, ...args] = start.ops[pc];
          steps++;
          const fn = vm[`op_${op}`];
          if (fn) {
            try { await fn.apply(vm, args); }
            catch (e) { note("errors", `${op}: ${e.message}`); }
          }
        }
        stats.ops += steps;
        if (steps === STEP_LIMIT && vm.script === start && vm.pc < start.ops.length) {
          stats.loops++;
          note("errors", `instruction limit reached in ${name}`);
        }
      } catch (e) {
        note("errors", e.message);
      }
      if ((index + 1) % 10 === 0) {
        log(`${index + 1} / ${vm.index.names.length}`);
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }
  } finally {
    globalThis.fetch = fetchOnce;
    console.warn = warn;
    console.error = error;
  }
  return { stats, ...problems };
}
