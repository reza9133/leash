// Preloaded by rehearsal/run.sh (node --import). The live run waits for deadlines of minutes; offline there is nothing to
// wait for, so a wait is skipped instead of slept: setTimeout(fn, ms) fires after ms / REHEARSAL_SPEED of real time and
// moves Date.now() forward by the rest. Chain time therefore advances by exactly the requested wait, while everything
// else (a transaction taking a second to run) still costs real time, so windows and grace periods behave as they do
// on the network. The stub sends Date.now() with every call, which is how the contract's own clock follows.
const speed = Number(process.env.REHEARSAL_SPEED || 1);
if (speed > 1) {
  const realNow = Date.now.bind(Date);
  const realSetTimeout = globalThis.setTimeout;
  let skipped = 0;
  Date.now = () => realNow() + skipped;
  globalThis.setTimeout = (fn, ms, ...rest) => {
    const wanted = Number(ms || 0);
    if (wanted < 500 || typeof fn !== "function") return realSetTimeout(fn, wanted, ...rest);
    const real = wanted / speed;
    return realSetTimeout(() => {
      skipped += wanted - real;
      fn(...rest);
    }, real);
  };
}
