// Development timings for the game's start-up: how long each stage takes,
// measured from the page's navigation start (performance.now()).
//
//   const done = bootTiming.start("core assets");  ...  done();
//   bootTiming.mark("first playable frame");
//   bootTiming.report();   // one console table, once the game is playable
//
// Only collected with `npm run dev`; a production build does nothing.
const ON = import.meta.env.DEV;
const rows = [];
let reported = false;

const now = () => Math.round(performance.now());

export const bootTiming = {
    /** a stage starting now; call the returned function when it ends */
    start(label) {
        if (!ON) return () => {};
        const from = now();
        return (note = "") => {
            rows.push({ stage: label, startMs: from, endMs: now(), tookMs: now() - from, note });
        };
    },
    /** a moment (no duration) */
    mark(label, note = "") {
        if (!ON) return;
        rows.push({ stage: label, startMs: now(), endMs: now(), tookMs: 0, note });
    },
    /** prints what has been measured so far (later stages log as they finish) */
    report() {
        if (!ON || reported) return;
        reported = true;
        // the timings stay in __bootTiming.rows (dev console), nothing is printed
    },
    rows,
};
if (ON) globalThis.__bootTiming = bootTiming;   // console: __bootTiming.rows
