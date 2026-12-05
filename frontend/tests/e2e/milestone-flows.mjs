// The 2.0 features through the UI, with the real contract behind the mock chain: the circuit breaker, keeper batches, the
// lapse of an AI approval when the policy is replaced, and the two-step ownership transfer.
import { launch } from "./harness.mjs";
import { startMock } from "./mock/chain.mjs";
import { ACCOUNTS } from "./mock/accounts.mjs";
import { check, failures, fillStable, shot, step } from "./lib.mjs";

const mock = await startMock({ fast: true });
const h = await launch({ mock });
const { page } = h;
const asWallet = async (acct) => {
  await page.evaluate((a) => window.__wallets.one.setAccounts([a]), acct.address);
  await page.waitForTimeout(300);
};
const doneCount = () => page.evaluate(() => document.querySelectorAll('[data-testid="tx-card"][data-phase="done"]').length);
// wait for one more finished transaction than there were before `action`
const txAfter = async (action) => {
  const before = await doneCount();
  await action();
  try {
    await page.waitForFunction((k) => document.querySelectorAll('[data-testid="tx-card"][data-phase="done"]').length >= k || document.querySelectorAll('[data-testid="tx-card"][data-phase="failed"]').length > 0, before + 1, { timeout: 90000 });
  } catch (err) {
    const cards = await page.evaluate(() => [...document.querySelectorAll('[data-testid="tx-card"]')].map((c) => `${c.getAttribute("data-phase")}: ${c.textContent.slice(0, 160)}`));
    console.log("tx cards at the timeout:", JSON.stringify(cards), "alerts:", JSON.stringify(await page.locator('[role="alert"]').allInnerTexts()));
    throw err;
  }
};
const view = async (fn, args) => mock.view(fn, args);

// poll the contract (not the transaction cards: finished cards fade away on their own)
const until = async (fn, args, pred, ms = 90000) => {
  const t0 = Date.now();
  for (;;) {
    const v = await view(fn, args);
    if (pred(v)) return v;
    if (Date.now() - t0 > ms) throw new Error(`timed out waiting for ${fn}(${args})`);
    await page.waitForTimeout(400);
  }
};
const POLICY = "Pay for cloud hosting and developer tooling for the research team. Nothing personal, no gambling.";
const fileRequest = async (n) => {
  await asWallet(ACCOUNTS.agent);
  await h.goto("/app/mandates/0?tab=requests");
  await page.getByTestId("request-form").waitFor();
  await fillStable(page, "rq-payee", ACCOUNTS.payee.address);
  await fillStable(page, "rq-amount", "0.2");
  await fillStable(page, "rq-purpose", `Hosting invoice number ${n} for the research cluster.`);
  await fillStable(page, "rq-evidence", `https://www.iana.org/domains/example?invoice=${n}`);
  await page.getByTestId("rq-submit").click();
  // the table is already there from the earlier requests: wait until the new row is in it
  await page.waitForFunction((k) => document.querySelectorAll('[data-testid="request-table"] tbody tr').length >= k, n, { timeout: 90000 });
};
const review = async (id) => {
  await asWallet(ACCOUNTS.stranger);
  await h.goto(`/app/requests/${id}`);
  await page.getByTestId("review-submit").click();
  await page.getByTestId("verdict").waitFor({ timeout: 90000 });
};

try {
  await step("set up", async () => {
    await h.goto("/app");
    await page.getByTestId("connect-prompt").click();
    await page.getByTestId("wallet-io.mock.one").click();
    await page.getByTestId("wallet-pill").waitFor();
    await h.goto("/app/new");
    await fillStable(page, "m-name", "Research budget");
    await fillStable(page, "m-policy", POLICY);
    await fillStable(page, "m-dep", "3");
    await fillStable(page, "m-guard", ACCOUNTS.guardian.address);
    await page.getByTestId("create-submit").click();
    await page.waitForURL(/mandates\/0/, { timeout: 90000 });
    await h.goto("/app/mandates/0?tab=seats");
    await fillStable(page, "g-who", ACCOUNTS.agent.address);
    await fillStable(page, "g-budget", "2");
    await txAfter(() => page.getByTestId("g-submit").click());
    await page.getByTestId("seat-table").waitFor();
    check(true, "a mandate with a guardian and a seat exists");
  });

  await step("the circuit breaker is set from the Manage tab", async () => {
    await h.goto("/app/mandates/0?tab=manage");
    await page.getByTestId("mg-breaker").selectOption("2");
    await shot(page, "m2-breaker-form");
    await page.getByTestId("breaker-save").click();
    await page.getByText("Saved.").first().waitFor({ timeout: 90000 });
    const m = await view("get_mandate", [0]);
    check(m.strike_limit === 2, "the strike limit is stored on the contract");
    await h.goto("/app/mandates/0");
    await page.getByText("Breaker: 2").first().waitFor();
    check(true, "the mandate header shows the breaker");
  });

  await step("a keeper batch pays two requests at once", async () => {
    await fileRequest(1);
    await fileRequest(2);
    await review(0);
    await review(1);
    await h.warp(3600);
    await asWallet(ACCOUNTS.stranger);
    await h.goto("/app/mandates/0?tab=requests");
    await page.getByTestId("keeper-bar").waitFor({ timeout: 60000 });
    await shot(page, "m2-keeper-bar");
    await page.getByTestId("keeper-pay").click();
    const [a, b] = [await until("get_request", [0], (r) => r.state === 4), await until("get_request", [1], (r) => r.state === 4)];
    check(a.state === 4 && b.state === 4, `both requests are paid by the one transaction (states ${a.state}/${b.state})`);
  });

  await step("replacing the policy lapses an AI approval", async () => {
    await fileRequest(3);
    await review(2);
    await asWallet(ACCOUNTS.owner);
    await h.goto("/app/mandates/0?tab=manage");
    await fillStable(page, "mg-policy", POLICY + " Office rent is covered as well.");
    await page.getByRole("button", { name: "Save policy" }).click();
    await page.getByText("Policy saved.").first().waitFor({ timeout: 90000 });
    await h.warp(3600);
    await asWallet(ACCOUNTS.stranger);
    await h.goto("/app/requests/2");
    await page.getByText("The owner replaced the policy after the AI approved this request").first().waitFor({ timeout: 30000 });
    check((await page.getByTestId("execute-submit").count()) === 0 || (await page.getByTestId("execute-submit").isDisabled()), "the lapsed approval cannot be paid");
    await shot(page, "m2-policy-lapse");
    await page.getByTestId("expire-submit").click();
    await page.getByText("Expired", { exact: false }).first().waitFor({ timeout: 90000 });
    const r = await view("get_request", [2]);
    check(r.state === 7, `anyone closed it (state ${r.state}, 7 = expired)`);
  });

  await step("two vetoes trip the breaker and the owner lifts it", async () => {
    for (const n of [4, 5]) {
      await fileRequest(n);
      await review(n - 1);
      await asWallet(ACCOUNTS.owner);
      await h.goto(`/app/requests/${n - 1}`);
      await fillStable(page, "note-veto", "Not what I meant to pay for.");
      await page.getByTestId("veto-submit").click();
      await page.getByText("Vetoed", { exact: false }).first().waitFor({ timeout: 90000 });
    }
    const m = await view("get_mandate", [0]);
    check(m.delegates[0].tripped === true && m.delegates[0].strikes === 2, "the seat is suspended after two strikes");
    await h.goto("/app/mandates/0?tab=seats");
    await page.getByText("Suspended").first().waitFor();
    await shot(page, "m2-suspended-seat");
    await page.getByTestId(`reset-${ACCOUNTS.agent.address}`).click();
    const m2 = await until("get_mandate", [0], (r) => r.delegates[0].tripped === false);
    check(m2.delegates[0].tripped === false && m2.delegates[0].strikes === 0, "the owner lifted the suspension");
  });

  await step("ownership moves in two steps", async () => {
    await asWallet(ACCOUNTS.owner);
    await h.goto("/app/mandates/0?tab=manage");
    await fillStable(page, "mg-heir", ACCOUNTS.stranger.address);
    await page.getByTestId("offer-submit").click();
    await page.getByText("Offer sent.").first().waitFor({ timeout: 90000 });
    await asWallet(ACCOUNTS.stranger);
    await h.goto("/app/mandates/0");
    await page.getByTestId("ownership-offer").waitFor({ timeout: 30000 });
    await shot(page, "m2-ownership-offer");
    await page.getByTestId("offer-accept").click();
    await page.waitForFunction(() => !document.querySelector('[data-testid="ownership-offer"]'), null, { timeout: 90000 });
    const m = await view("get_mandate", [0]);
    check(m.owner.toLowerCase() === ACCOUNTS.stranger.address.toLowerCase() && m.pending_owner === "", "the heir is the owner");
  });
} finally {
  
  await h.close();
  await mock.close();
}
console.log(failures() ? `${failures()} failed` : "all passed");
process.exit(failures() ? 1 : 0);
