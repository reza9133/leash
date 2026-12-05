// Records the walkthrough that the site plays on /demo: the real app, the real contract behind the mock chain, a scripted
// reviewer, captions burned into the picture and a visible cursor. The recording is a .webm; scripts/make-demo.sh turns it
// into the files the site serves (mp4, webm, poster and captions).
//
//   cd frontend && npm run build && node tests/e2e/demo-video.mjs      writes /tmp/leash-demo/leash-walkthrough.webm + .vtt
import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import { launch } from "./harness.mjs";
import { startMock } from "./mock/chain.mjs";
import { ACCOUNTS } from "./mock/accounts.mjs";

const OUT = process.env.DEMO_DIR ?? "/tmp/leash-demo";
mkdirSync(OUT, { recursive: true });
const mock = await startMock({ fast: true });
const h = await launch({ mock, theme: "dark", motion: true, viewport: { width: 1280, height: 720 }, recordVideo: { dir: OUT, size: { width: 1280, height: 720 } } });
const { page } = h;
const T0 = Date.now();
const cues = [];
const chapters = [];

// ---- the overlay: captions and a cursor (a recording does not show the pointer) ------------------------------------------
await h.context.addInitScript(() => {
  const CSS = `
    #__cap{position:fixed;left:50%;bottom:26px;transform:translateX(-50%);max-width:880px;padding:12px 22px;border-radius:14px;
      background:rgba(12,14,18,.88);color:#fff;font:600 19px/1.35 system-ui,sans-serif;text-align:center;z-index:2147483646;
      box-shadow:0 10px 40px rgba(0,0,0,.45);border:1px solid rgba(255,255,255,.14);transition:opacity .25s;pointer-events:none}
    #__cap b{color:#ff8a5c} #__cap:empty{opacity:0}
    #__cur{position:fixed;width:22px;height:22px;margin:-4px 0 0 -4px;border-radius:50%;background:rgba(255,90,31,.35);
      border:2px solid #ff5a1f;z-index:2147483647;pointer-events:none;left:-40px;top:-40px;transition:transform .12s}
    #__cur.down{transform:scale(.7);background:rgba(255,90,31,.7)}`;
  const mount = () => {
    if (document.getElementById("__cap") || !document.body || !document.head) return;
    const st = document.createElement("style");
    st.textContent = CSS;
    document.head.appendChild(st);
    for (const id of ["__cap", "__cur"]) {
      const d = document.createElement("div");
      d.id = id;
      document.body.appendChild(d);
    }
    window.__setCaption(sessionStorage.getItem("__cap") ?? "");
    const cur = document.getElementById("__cur");
    document.addEventListener("mousemove", (e) => { cur.style.left = e.clientX + "px"; cur.style.top = e.clientY + "px"; }, true);
    document.addEventListener("mousedown", () => cur.classList.add("down"), true);
    document.addEventListener("mouseup", () => cur.classList.remove("down"), true);
  };
  window.__setCaption = (t) => {
    sessionStorage.setItem("__cap", t);
    const el = document.getElementById("__cap");
    if (el) el.innerHTML = t;
  };
  document.addEventListener("DOMContentLoaded", mount);
  new MutationObserver(mount).observe(document, { childList: true, subtree: true });
});

const pause = (ms) => page.waitForTimeout(ms);
const caption = async (html, ms = 2200, chapter = null) => {
  const at = (Date.now() - T0) / 1000;
  cues.push({ at, text: html.replace(/<[^>]+>/g, "") });
  if (chapter) chapters.push({ at: Math.max(0, Math.floor(at) - 0), title: chapter });
  await page.evaluate((t) => window.__setCaption?.(t), html);
  await pause(ms);
};
const aim = async (loc) => {
  await loc.scrollIntoViewIfNeeded();
  const box = await loc.boundingBox();
  if (box) await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 16 });
  await pause(220);
};
const click = async (loc) => { await aim(loc); await loc.click(); };
const type = async (testId, text, delay = 14) => {
  const loc = page.getByTestId(testId);
  await aim(loc);
  await loc.click();
  for (let i = 0; i < 6; i++) {
    await loc.fill("");
    await loc.pressSequentially(text, { delay });
    await pause(120);
    if ((await loc.inputValue()) === text) return; // React can drop the first input right after a lazy page appears
  }
  throw new Error(`${testId}: the value did not stick`);
};
const asWallet = async (acct) => {
  await page.evaluate((a) => window.__wallets.one.setAccounts([a]), acct.address);
  await pause(500);
};
const doneCount = () => page.evaluate(() => document.querySelectorAll('[data-testid="tx-card"][data-phase="done"]').length);
const txAfter = async (action) => {
  const before = await doneCount();
  await action();
  await page.waitForFunction((k) => document.querySelectorAll('[data-testid="tx-card"][data-phase="done"]').length >= k || document.querySelectorAll('[data-testid="tx-card"][data-phase="failed"]').length > 0, before + 1, { timeout: 90000 });
};
const view = (fn, args) => mock.view(fn, args);

// poll the contract (not the transaction cards: finished cards fade away on their own)
const until = async (fn, args, pred, ms = 90000) => {
  const t0 = Date.now();
  for (;;) {
    const v = await view(fn, args);
    if (pred(v)) return v;
    if (Date.now() - t0 > ms) throw new Error(`timed out waiting for ${fn}(${args})`);
    await pause(400);
  }
};
const POLICY = "Pay for cloud hosting and developer tooling for the research team. Nothing personal, no gambling.";

async function fileRequest(n, amount = "0.2") {
  await asWallet(ACCOUNTS.agent);
  await h.goto("/app/mandates/0?tab=requests");
  await page.getByTestId("request-form").waitFor();
  await type("rq-payee", ACCOUNTS.payee.address, 4);
  await type("rq-amount", amount, 40);
  await type("rq-purpose", `Hosting invoice number ${n} for the research cluster.`, 8);
  await type("rq-evidence", `https://www.iana.org/domains/example?invoice=${n}`, 4);
  await click(page.getByTestId("rq-submit"));
  // the table is already there from the earlier requests: wait until the new row is in it
  await page.waitForFunction((k) => document.querySelectorAll('[data-testid="request-table"] tbody tr').length >= k, n, { timeout: 90000 });
  await pause(900);
}
async function review(id) {
  await asWallet(ACCOUNTS.stranger);
  await h.goto(`/app/requests/${id}`);
  await pause(700);
  await click(page.getByTestId("review-submit"));
  await page.getByTestId("verdict").waitFor({ timeout: 90000 });
  await pause(1500);
}

try {
  // ---- 1. the idea ----------------------------------------------------------------------------------------------------
  await h.goto("/");
  await caption("<b>Leash</b>: a spending mandate for autonomous agents. The AI reviewer can only say <b>no</b>.", 3600, "What Leash is");
  await caption("Release 2.0 runs on GenVM v0.4 and adds a circuit breaker, ownership transfer, keeper batches and policy-bound approvals.", 4200);
  await h.goto("/app");
  await click(page.getByTestId("connect-prompt"));
  await pause(700);
  await click(page.getByTestId("wallet-io.mock.one"));
  await page.getByTestId("wallet-pill").waitFor();
  await pause(900);

  // ---- 2. the owner opens a mandate ----------------------------------------------------------------------------------------
  await caption("The owner writes the spending policy in plain words and funds a mandate.", 1800, "Open a mandate");
  await h.goto("/app/new");
  await type("m-name", "Research budget", 30);
  await type("m-policy", POLICY, 7);
  await type("m-dep", "3", 80);
  await type("m-guard", ACCOUNTS.guardian.address, 4);
  await pause(500);
  await click(page.getByTestId("create-submit"));
  await page.waitForURL(/mandates\/0/, { timeout: 90000 });
  await pause(1600);

  // ---- 3. a seat for an agent ------------------------------------------------------------------------------------------
  await caption("An agent gets a <b>seat</b> with its own budget. Everyone else can only watch.", 1600, "Give an agent a seat");
  await h.goto("/app/mandates/0?tab=seats");
  await type("g-who", ACCOUNTS.agent.address, 4);
  await type("g-budget", "2", 80);
  await txAfter(() => click(page.getByTestId("g-submit")));
  await page.getByTestId("seat-table").waitFor();
  await pause(1500);

  // ---- 4. NEW: the circuit breaker ---------------------------------------------------------------------------------------
  await caption("<b>New:</b> the circuit breaker. After two strikes a seat is suspended on its own.", 1800, "New: circuit breaker");
  await h.goto("/app/mandates/0?tab=manage");
  await pause(600);
  const sel = page.getByTestId("mg-breaker");
  await aim(sel);
  await sel.selectOption("2");
  await pause(700);
  await click(page.getByTestId("breaker-save"));
  await page.getByText("Saved.").first().waitFor({ timeout: 90000 });
  await pause(1600);

  // ---- 5. requests and the AI review ---------------------------------------------------------------------------------------
  await caption("The agent asks to pay someone. The contract checks every limit with plain arithmetic.", 1800, "Requests and the AI review");
  await fileRequest(1);
  await fileRequest(2);
  await caption("Anyone can ask for the review. The AI reads the policy and the evidence page, and it can only lower what the code allows.", 2400);
  await review(0);
  await review(1);

  // ---- 6. NEW: keeper batch ------------------------------------------------------------------------------------------------
  await h.warp(3600);
  await asWallet(ACCOUNTS.stranger);
  await h.goto("/app/mandates/0?tab=requests");
  await page.getByTestId("keeper-bar").waitFor({ timeout: 60000 });
  await caption("<b>New:</b> keeper batches. One transaction pays every request that is ready, each through the same checks.", 2600, "New: keeper batches");
  await click(page.getByTestId("keeper-pay"));
  await until("get_request", [0], (r) => r.state === 4);
  await until("get_request", [1], (r) => r.state === 4);
  await pause(1800);

  // ---- 7. NEW: approvals bound to the policy -------------------------------------------------------------------------------
  await fileRequest(3);
  await review(2);
  await caption("The AI approved request 3. Now the owner tightens the policy...", 1800, "New: approvals follow the policy");
  await asWallet(ACCOUNTS.owner);
  await h.goto("/app/mandates/0?tab=manage");
  await type("mg-policy", POLICY + " Office rent is covered as well.", 6);
  await click(page.getByRole("button", { name: "Save policy" }));
  await page.getByText("Policy saved.").first().waitFor({ timeout: 90000 });
  await h.warp(3600);
  await asWallet(ACCOUNTS.stranger);
  await h.goto("/app/requests/2");
  await page.getByText("The owner replaced the policy after the AI approved this request").first().waitFor({ timeout: 30000 });
  await caption("<b>New:</b> an AI approval does not outlive the policy it was given under. It cannot be paid; anyone can close it.", 3000);
  await click(page.getByTestId("expire-submit"));
  await page.getByText("Expired", { exact: false }).first().waitFor({ timeout: 90000 });
  await pause(1500);

  // ---- 8. NEW: strikes trip the breaker -------------------------------------------------------------------------------------
  await caption("Two vetoes by the owner count as two strikes...", 1800, "New: strikes suspend a seat");
  for (const n of [4, 5]) {
    await fileRequest(n);
    await review(n - 1);
    await asWallet(ACCOUNTS.owner);
    await h.goto(`/app/requests/${n - 1}`);
    await type("note-veto", "Not what I meant to pay for.", 18);
    await click(page.getByTestId("veto-submit"));
    await page.getByText("Vetoed", { exact: false }).first().waitFor({ timeout: 90000 });
    await pause(900);
  }
  await h.goto("/app/mandates/0?tab=seats");
  await page.getByText("Suspended").first().waitFor();
  await caption("...and the seat is <b>suspended</b>. It cannot file requests, and everything it had open can be closed by anyone.", 3200);
  await click(page.getByTestId(`reset-${ACCOUNTS.agent.address}`));
  await until("get_mandate", [0], (r) => r.delegates[0].tripped === false);
  await caption("Only the owner can lift the suspension.", 1800);

  // ---- 9. NEW: ownership in two steps ------------------------------------------------------------------------------------
  await caption("<b>New:</b> handing a mandate over takes two steps. The owner makes an offer...", 1600, "New: ownership transfer");
  await h.goto("/app/mandates/0?tab=manage");
  await type("mg-heir", ACCOUNTS.stranger.address, 4);
  await click(page.getByTestId("offer-submit"));
  await page.getByText("Offer sent.").first().waitFor({ timeout: 90000 });
  await pause(1000);
  await asWallet(ACCOUNTS.stranger);
  await h.goto("/app/mandates/0");
  await page.getByTestId("ownership-offer").waitFor({ timeout: 30000 });
  await caption("...and the heir accepts. Until then nothing changes.", 2200);
  await click(page.getByTestId("offer-accept"));
  await page.waitForFunction(() => !document.querySelector('[data-testid="ownership-offer"]'), null, { timeout: 90000 });
  await pause(1800);
  const m = await view("get_mandate", [0]);
  if (m.owner.toLowerCase() !== ACCOUNTS.stranger.address.toLowerCase()) throw new Error("the handover did not happen");

  // ---- 10. the end ----------------------------------------------------------------------------------------------------------
  await h.goto("/docs/whats-new");
  await caption("Everything you saw ran on the real contract. The documentation lists every method, every error and every limit.", 4200, "Where to go next");
  await caption("<b>Leash 2.0</b>: GenVM v0.4, Consensus v0.6 fees, and an AI that can only say no.", 3600);
} finally {
  const end = (Date.now() - T0) / 1000;
  const fmt = (t) => `${String(Math.floor(t / 3600)).padStart(2, "0")}:${String(Math.floor((t % 3600) / 60)).padStart(2, "0")}:${(t % 60).toFixed(3).padStart(6, "0")}`;
  const vtt = ["WEBVTT", "", ...cues.map((c, i) => `${i + 1}\n${fmt(c.at)} --> ${fmt(cues[i + 1]?.at ?? end)}\n${c.text}\n`)].join("\n");
  writeFileSync(`${OUT}/leash-walkthrough.vtt`, vtt);
  writeFileSync(`${OUT}/chapters.json`, JSON.stringify(chapters, null, 2) + "\n");
  const video = page.video();
  await page.close();
  const path = await video?.path();
  if (path) renameSync(path, `${OUT}/leash-walkthrough.webm`);
  console.log(`recorded ${end.toFixed(1)} s, ${cues.length} captions, page errors: ${JSON.stringify(h.errors.slice(0, 5))}`);
  await h.close();
  await mock.close();
}
