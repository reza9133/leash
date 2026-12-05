// Tiny helpers for the flow scripts.
import { mkdirSync } from "node:fs";
export const SHOTS = process.env.SHOTS_DIR ?? "/tmp/leash-shots";
mkdirSync(SHOTS, { recursive: true });
let failed = 0;
export const results = [];
export function check(cond, what) {
  results.push({ ok: !!cond, what });
  console.log(`${cond ? "ok  " : "FAIL"} ${what}`);
  if (!cond) failed++;
}
export const failures = () => failed;
export async function step(name, fn) {
  try {
    await fn();
  } catch (e) {
    check(false, `${name}: ${String(e.message).split("\n").slice(0, 7).join(" | ")}`);
  }
}
export const shot = (page, name) => page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true, animations: "disabled", timeout: 60000 });

/** Fills a field and makes sure the value stuck. Right after a lazy page appears, React can drop the very first input event
 *  (the field is back to empty 50 ms later); a real user does not type that fast, a test does. */
export async function fillStable(page, testId, text, tries = 6) {
  const loc = page.getByTestId(testId);
  for (let i = 0; i < tries; i++) {
    await loc.fill(text);
    await page.waitForTimeout(150);
    if ((await loc.inputValue()) === text) return;
  }
  throw new Error(`${testId}: the value did not stick after ${tries} tries`);
}
