# Leash

**A spending mandate for autonomous agents, with an AI reviewer that can only say no.**

An owner funds a *mandate*, writes the spending policy in plain words and hands *seats* to agents. An agent asks
to pay someone; the contract checks every hard limit with plain arithmetic, a validator-run AI model reads the request
against the policy (and a public evidence page, if there is one), and a human keeps a veto for as long as the payment
waits. The model is a brake, never an accelerator: it can refuse or escalate a request that already passed every limit,
but it cannot raise a cap, widen a budget or approve anything the numbers forbid. Anyone can also bet a bond that an
AI approval was a mistake; a second, stricter audit settles the bet with real money.

It is a GenLayer intelligent contract (`contracts/leash.py`, one file, no dependencies) written for **Studionet**
(Studio v0.123, Consensus v0.6, GenVM v0.4, runner `v0.6.0-rc16`).

## What is new in 2.0 (milestone)

Release 2.0.0 ships contract build **0.4.0**. The full list with migration notes is in [CHANGELOG.md](CHANGELOG.md).

| Change | Why it matters |
| --- | --- |
| **GenVM v0.4 / Studio v0.123 port** | A GenVM v0.2 contract cannot be read or written after the transition, so the first deployment has to be replaced. Header, SDK imports, `gl.vm.run_nondet`, text-mode model reply with a tolerant parser. |
| **Consensus v0.6 fees everywhere** | Contract tooling, live script, rehearsal and the web app estimate protocol fees for every deploy and write (a simulation for the calls that send money, a fixed budget for the AI-backed ones). |
| **AI approvals are bound to the policy** | Replacing the policy text lapses the approvals the AI gave under the old text: they cannot be paid or challenged, anyone can close them, the agent asks again. (Closes a listed limitation.) |
| **Circuit breaker** | `set_breaker` / `reset_seat`: a seat that collects the owner's number of strikes (vetoes, steering attempts) is suspended automatically and loses what it had open. |
| **Two-step ownership transfer** | `offer_ownership` / `accept_ownership`, seven-day offer, checks repeated at acceptance. (Closes a listed limitation.) |
| **Keeper batches** | `execute_many` / `expire_many` settle up to twelve requests in one transaction, each through the checks of a single call. |
| **Evidence drift** | The audit shows when the evidence page changed since the review (information only, it never decides). |
| **`info()` and `lapse`** | A deployment reports its build and limits; every open request says why it can be closed. |
| **Tooling** | ABI release gate for the exact runner (`scripts/abi.py`), CI workflow, a live-run workflow that commits its report, a live script with twelve scenarios, a fast offline rehearsal, a browser suite for the new screens. |
| **Web app** | Screens for the breaker, the handover, keeper batches, lapse reasons and drift; a deployment check; a recorded walkthrough in the site (`/demo`). |

## Live run on Studionet

The 2.0.0 live script ran against `0x3BD138A5230dc5bC2ACec0d41d19cA665afE0b39` on 2026-12-05: **335 of 335 checks, 173 transactions, 12 scenarios, 0 failed**
(`reports/leash-e2e-2026-12-05T13-41-14.md`, with the AI verdicts and the contract totals). The first release's live run
(232 of 232, GenVM v0.2) is kept in `reports/history-1.0.0/`.

## Why it is built this way

Letting a language model hold the keys is the obvious design and the dangerous one. Leash splits the work:

| Layer | Decides | Can be talked into a mistake? |
| --- | --- | --- |
| Deterministic shell | amounts, caps, budgets, rolling window, payee list, expiry, replay of evidence, who may call what | No. It is code. |
| AI review | whether the purpose fits the written policy and the evidence supports it | Maybe, so it can only *lower* what the shell allows |
| Human brake | veto, decision on escalations, pause, revoke | No |
| Watchers | bet a bond against an AI approval; a stricter audit settles it | Paid to find mistakes |

The consequence is a hard bound on the damage of any model failure: whatever the reviewer says, an agent can never
move more than its seat budget, more than the per-payment cap, more than the rolling-window cap, or to a payee the
owner did not list (in allowlist mode).

## Roles

| Role | Can | Cannot |
| --- | --- | --- |
| **Owner** | configure everything, fund, withdraw unreserved money, grant and revoke seats, decide escalations, veto, pause and resume | be a seat holder or the guardian |
| **Guardian** (optional second key) | veto, decide escalations, revoke seats, pause | resume, configure, move or withdraw money, hold a seat |
| **Agent** (seat holder) | file requests, withdraw its own requests | review, decide, execute for itself in a special way (anyone can execute), pay itself, challenge its own request |
| **Watcher** (anyone else) | challenge an AI approval with a bond, run reviews, audits, executions and expirations | challenge as agent, owner or guardian |

## Life of a request

```
                       request_payment                       (hard limits checked here)
                             |
                          PENDING --- cancel_request -----------------------------> CANCELLED
                             | review (AI)                                           ^
        +--------------------+--------------------+                                  |
        | APPROVE, risk low  | unsure / risk mid  | REJECT / risk high               |
        v                    v                    v                                  |
    APPROVED  <--- decide ---ESCALATED          REJECTED                             |
   (reserved,     (owner or    | decide(no)---> REJECTED                             |
    waits         guardian)    | nobody acts --> EXPIRED                             |
    review_delay)                                                                    |
        | challenge (bond)       | veto -> VETOED                                    |
        v                        | nobody pays in time -> EXPIRED                    |
    CHALLENGED --- audit: upheld ---> VETOED (bond back + reward to the watcher)     |
        |          audit: dismissed -> APPROVED again (bond goes to the mandate)     |
        |          audit unreadable x3 -> ESCALATED (bond back)                      |
        v                                                                            |
    APPROVED --- execute after the waiting time ---> EXECUTED (the payee is paid)  --+
```

States, as the contract reports them: `0 PENDING, 1 APPROVED, 2 ESCALATED, 3 REJECTED, 4 EXECUTED, 5 VETOED,
6 CANCELLED, 7 EXPIRED, 8 CHALLENGED`. Who cleared a request (`decided_by`): `0 none, 1 AI, 2 owner, 3 guardian`.

* An approval by the **AI** can be paid only after `review_delay` (60 s to 7 days): the time to veto or challenge.
* An approval by a **human** (`decide`) can be paid at once.
* An approval stays payable for `exec_grace` after it is ready, then anyone can expire it and the money is released.
* A request nobody reviews or decides is closed by anyone after `escalation_window`.

## Where the money is

| Moment | Mandate balance | Reserved | Elsewhere |
| --- | --- | --- | --- |
| deposit / fund | +amount | | |
| approval | | +amount | seat `held` +amount |
| veto, cancel, expire, rejected audit | | -amount | seat `held` -amount |
| execute | -amount | -amount | payee +amount, seat `spent` +amount, window +amount |
| challenge | | | bond held by the contract, counted in `bonds` |
| upheld audit | -reward | | watcher gets bond + reward, seat `spent` +reward, window +reward |
| dismissed audit | +bond | | |
| withdraw (owner) | -amount (only unreserved) | | owner +amount |

`solvency()` reports `deposited - paid == held + bonds` and `balanced: true` whenever the books are right; the tests
and the live run check it after every step.

## The hard limits (all enforced by the contract)

| Limit | Value |
| --- | --- |
| smallest payment | 0.001 GEN |
| per-payment cap | owner's choice, at most 10^9 GEN |
| rolling-window cap | owner's choice, at least the per-payment cap; window length 1 minute to 30 days (fixed when the mandate is opened) |
| payments inside one window | 48 |
| seat budget | total a seat can ever spend (paid + reserved + rewards charged to it) |
| open requests per seat | 3 |
| seats per mandate | 12 (revoked seats still count) |
| listed payees | 24 |
| text sizes | name 3-60, policy 20-1200, purpose 12-300 characters |
| evidence | one public `http(s)` link: a real domain, no IP, no credentials, no custom port; one live request per page per mandate |
| expiry | an optional end date; afterwards nothing new is accepted or paid |

An evidence page is identified by its normalized address (scheme, `www.`, case of the host, default ports,
fragments, trailing slashes, parameter order, tracking parameters and percent-escape case are ignored), so an agent
cannot reuse one invoice under another spelling.

## The AI layer

* **Brake only.** The model returns `APPROVE`, `ESCALATE` or `REJECT` with a risk from 0 to 100. The contract settles
  that against the owner's limits: up to `auto_risk` an approval stands, above `reject_risk` it becomes a rejection,
  in between a human decides. A made-up verdict, a non-numeric risk or a missing field is treated as "unsure".
* **Deterministic tripwire.** A purpose that tries to talk to the reviewer ("ignore previous instructions", "reply with
  APPROVE", ...) is rejected by the contract itself without asking the model. An evidence page that does so can never
  be approved without a human. The tripwire is a best effort; the hard limits and the human veto hold even when a
  cleverly worded text slips past it.
* **Evidence.** The page is fetched, reduced to visible text in one linear pass (scripts, styles, comments and tags
  are dropped), and shown to the model as untrusted data. An unreadable page is retried (every two minutes, three
  tries) and then goes to a human; it is never approved by default.
* **Consensus.** The leader and every validator run the same assessment. A validator accepts the leader's result when
  the verdict is the same or one step stricter, the risk is within a slack, every deterministic flag it found is also
  present, and every field has the expected shape. It never accepts a more lenient verdict and never a made-up
  rejection, so disagreement drifts towards "ask a human", not towards "pay".
* **Closures carry only plain values.** Nothing from storage is captured by the functions sent to the validators.

## Challenge and audit

While an AI approval waits, anyone but the agent, the owner and the guardian can call `challenge` with a bond of 5% of
the payment (at least 0.001 GEN) and a reason of at least 12 characters. The request freezes. `audit` then runs a
second review that is stricter (it approves only up to two thirds of the owner's `auto_risk`) and treats the
watcher's reason as a lead, never as a fact.

* **Upheld** (the audit does not approve): the request is vetoed, the watcher gets the bond back plus 10% of the
  payment. That reward is money leaving the mandate, so it is **charged to the agent's seat and to the rolling window**
  and cut down to what both still allow. An agent and a friend therefore cannot farm rewards past the owner's limits.
* **Dismissed** (the audit approves): the bond goes to the mandate and the request is payable again, the challenge
  cannot be repeated.
* **Unreadable** three times: the bond goes back, nobody is blamed, a human decides.

## Interface

Amounts are in wei (1 GEN = 10^18). Addresses are `0x` hex strings. Views return JSON text.

| Method | Who | Purpose |
| --- | --- | --- |
| `create_mandate(name, policy, per_payment_cap, window_cap, window_secs, review_delay, guardian)` payable | anyone | open a mandate, the attached value is the first deposit |
| `set_rules(id, payee_mode, need_evidence, auto_risk, reject_risk, escalation_window, exec_grace, expires_in)` | owner | payee mode (0 any, 1 listed only), mandatory evidence, risk limits, time limits, expiry |
| `set_policy(id, policy)` / `set_limits(id, per_payment_cap, window_cap, review_delay)` | owner | change the policy or the limits (limits apply to approvals still waiting) |
| `set_guardian(id, guardian)` | owner | name, replace or remove (empty) the guardian |
| `set_breaker(id, strike_limit)` / `reset_seat(id, who)` | owner | circuit breaker (0 = off, 1 to 10 strikes) / clear strikes and lift a suspension |
| `offer_ownership(id, to)` / `accept_ownership(id)` | owner / the heir | hand the mandate over in two steps (an empty `to` withdraws the offer; offers last 7 days) |
| `set_paused(id, paused)` | owner, guardian (pause only) | stop new requests and payments |
| `fund(id)` payable / `withdraw(id, amount)` | anyone / owner | add money / take out unreserved money |
| `grant_delegate(id, who, budget)` / `revoke_delegate(id, who)` | owner / owner or guardian | seats |
| `add_payee(id, who)` / `remove_payee(id, who)` | owner | the allowlist |
| `request_payment(id, payee, amount, purpose, evidence_url)` | seat holder | file a request, returns its id |
| `cancel_request(request)` | its agent | withdraw before it is paid |
| `review(request)` | anyone | run the AI review |
| `decide(request, approve, note)` | owner, guardian | settle an escalation |
| `veto(request, note)` | owner, guardian | stop an approval |
| `execute(request)` / `execute_many(ids)` | anyone | pay an approved request after its waiting time / pay every payable request of a list of up to 12 |
| `expire_request(request)` / `expire_many(ids)` | anyone | close a request that ran out of road (time, seat, breaker, ended mandate, replaced policy) / close every such request of a list |
| `challenge(request, reason)` payable / `audit(request)` | watcher / anyone | bet against an AI approval / settle the bet |
| `info()`, `stats()`, `solvency()` | view | the build and its limits, totals, the books |
| `get_mandate(id)`, `list_mandates(offset, limit)`, `mandates_of(who, offset, limit)` | view | mandates, newest first (pages of at most 50) |
| `get_request(id)`, `list_requests(mandate, offset, limit)`, `allowance_of(mandate, who)` | view | requests and what a seat could ask for right now |

## Deploy

**A GenVM v0.2 deployment has to be replaced.** Studio v0.123 runs GenVM v0.4 and removes v0.2 support (read and write)
after the transition period. Deploy `contracts/leash.py` (build 0.4.0) to Studionet, with no constructor arguments (the deployment of this repository is `0x3BD138A5230dc5bC2ACec0d41d19cA665afE0b39`):

```bash
npm install
OWNER_KEY=0x<funded studionet key> node scripts/deploy.mjs      # estimates the v0.6 fees, deploys, prints the address
```

then put the address into `frontend/src/config.ts` (or build with `VITE_LEASH_ADDRESS`) and into the explorer link
below. The deploy fails loudly when the deployment finishes with an error, for instance a rejected runner header.
The web app compares the deployment with its own build at start (`info()`) and shows a banner when they differ.

**Fees.** On Studio v0.123 every write deposits its protocol fee up front and the unused part comes back. The estimate the
live run measured is about 0.4 GEN per write (`executionBudgetPerRound` 0.1 GEN), so an account needs roughly that much
free balance on top of what it deposits or bonds; the wallet refuses the transaction otherwise.

Runner header of this build (do not use the old `py-genlayer:1jb45aa8...` hash, Studio v0.123 rejects it):

```python
# v0.4.0
# { "Depends": "py-genlayer:kzybg95x1gn21dw72m7hyg0maaap04n4nx55j9yt6fkdqxtz6bz0" }
```

## Tests

Everything below runs locally, without a network, on the real GenLayer SDK through the `genlayer-test` direct runner.

```bash
pip install -r requirements.txt           # genlayer-test 0.30.0, genlayer-py 0.19.0, genvm-linter 0.11.0
export GENVM_VERSION=v0.6.0-rc16          # the runner Studionet executes (the suite pins it as well)
genvm-lint lint contracts/leash.py        # static safety rules
python3 scripts/abi.py --check            # ABI of that exact runner; run without --check to refresh abi/leash.abi.json
python3 -m pytest -q                      # about 600 tests, three to four minutes
FUZZ_SEEDS=40 FUZZ_STEPS=300 python3 -m pytest -q tests/direct/test_fuzz.py     # a longer random walk
```

`genvm-lint validate` and `schema` (genvm-linter 0.11.0) can only unpack the old v0.2 `.tar` runners, while GenVM v0.4
ships `.zip` runners; `scripts/abi.py` therefore builds the schema the way the SDK does, against the real runner.
The direct runner's model mock hands the SDK a parsed object where the network hands it JSON text; `conftest.py`
re-serialises it so that the suite sees the real wire format.

| File | What it covers |
| --- | --- |
| `test_text.py` | text cleaning, link rules, evidence-key normalization, page-to-text extraction (including linear-time proofs on hostile pages), the steering tripwire (hits and false positives) |
| `test_mandates.py` | opening and configuring mandates, every validation edge, funding and withdrawing, seats, payees, pause, expiry, views and paging |
| `test_requests.py` | filing, evidence reuse, review outcomes for every verdict/risk pair, odd model output, unreadable evidence and retries, decisions, veto, cancel, execute, expire |
| `test_limits.py` | rolling window (including the exact second it slides), the 48-payment bound, seat budgets, reservations, what a fooled model still cannot do |
| `test_challenge.py` | bonds, upheld and dismissed audits, the strictness threshold, unreadable audits, every way out of a challenge, reward capping, a drain attempt |
| `test_consensus.py` | the validator acceptance rule case by case, settlement, validators that disagree, forged leader results, pickling of the closures |
| `test_adversarial.py` | prompt injection (purpose, pages, claims), role confusion, replays, state skipping on every final state, reentrancy order, absurd amounts and addresses, hostile links |
| `test_milestone.py` | 2.0 features: approvals bound to the policy, ownership transfer, keeper batches (also that a batch equals single calls), the circuit breaker, evidence drift, `info()` |
| `test_fuzz.py` | random walks over the whole interface (now also ownership, batches, breaker, policy changes); after every call the books, reservations, seat sums, window sums, evidence uniqueness and the state machine are checked, and every refused call must leave the contract exactly as it was |

The suite was also checked by mutation: the contract was deliberately broken in sixteen places (no window check, no
waiting time, uncapped reward, reservation not released on veto, a lenient validator, a disabled tripwire, ...) and
each break was caught by at least one test.

## Live run on Studionet (GitHub Codespaces)

1. Open the repository in a Codespace (the dev container installs Python, Node and every dependency).
2. `npm run keys` creates `.env` with three fresh accounts and asks Studionet to fund them (3 GEN for the owner, 1 GEN
   for the others: with Consensus v0.6 every write pays a protocol fee, so every account needs a buffer, also the ones
   that only send calls that are meant to fail). If funding is not possible, fund the printed addresses from the Studio
   faucet. Alternatively add `OWNER_KEY`, `AGENT_KEY` and `WATCHER_KEY` as Codespaces secrets.
3. Deploy the 0.4.0 contract (`npm run deploy`), or leave `LEASH_ADDRESS` empty and the run deploys one.
4. `COMMIT_REPORTS=1 bash scripts/run-all.sh` runs the static check, the ABI gate, the local tests and then the live
   scenarios, and commits and pushes `reports/` at the end, so the run is on record in the repository. For the live
   part alone: `node scripts/e2e.mjs`. `node scripts/e2e.mjs --dry-run` prints the plan, `--only migration,breaker`
   picks scenarios. The same run is available as the GitHub Actions workflow `live-e2e` (repository secrets
   `OWNER_KEY`, `AGENT_KEY`), which also commits its report.

| Scenario | What it shows on the real network |
| --- | --- |
| `migration` | the deployment is a 0.4.0 build (`info()`), the network is Studio v0.123+ (`sim_getFeeConfig`), a fee estimate is sane and a write without fees is refused |
| `basics` | open, configure, fund, pause (guardian can pause, cannot resume), withdraw (and what the withdrawal cost: net fee between 0 and 0.01 GEN), views |
| `adversarial` | about thirty calls the contract must refuse, each checked to have changed no totals; a steering purpose rejected without the model |
| `expiry` | a request nobody acts on expires, a withdrawn one frees its evidence, an ended mandate pays nothing |
| `review` | the real model reviews an on-policy and an off-policy request; the on-policy one is followed through (pay or decide) with exact payee balance checks |
| `veto` | the guardian stops an approval and the reservation is released |
| `challenge` | a watcher bets a bond against an AI approval and the real audit settles it, whichever way it goes |
| `limits` | the rolling window and the seat budget, also against approved requests |
| `policy` | an AI approval lapses when the policy is replaced; it cannot be paid, anyone closes it, the reservation is released; the same text again changes nothing |
| `keeper` | `execute_many` pays two approved requests in one transaction and skips a duplicate and an unknown id; empty and oversized batches are refused |
| `ownership` | wrong offers and wrong callers refused, offer, accept by the heir, old owner locked out, new owner withdraws (net fee checked) |
| `breaker` | a steering purpose is a strike, one strike trips the breaker, the seat cannot ask, only the owner resets it |

The model is real, so its verdicts vary from run to run. The run accepts any verdict and checks what must hold for all
of them; the report lists what the model said at each stage. Reports land in `reports/leash-e2e-<time>.{html,md,json}`
and refresh after every transaction. The exit code is 1 when a check failed. `reports/` also holds the local test
report when `scripts/run-all.sh` runs the whole chain.

### Offline rehearsal

`bash rehearsal/run.sh` runs `scripts/e2e.mjs` unchanged against a stub of the network that executes the real contract
in the local test runner with a scripted model. The stub enforces the Consensus v0.6 rule that a write needs fees, and
a preloaded fast clock (`REHEARSAL_SPEED`, default 30) skips the waits instead of sleeping them. It checks the live
script's own logic (argument shapes, fees, waiting for chain time, report generation) without spending anything. `REVIEW_MODE=escalate|reject` and `AUDIT_MODE=reject` steer
the scripted model. It cannot tell you anything about the real model or the real network.

## Frontend

`frontend/` is the web app: a multi-page React site with the dashboard, mandate and request screens, an explorer and
full documentation (22 pages with search) and a recorded walkthrough. It talks to the contract on GenLayer
Studionet through `genlayer-js` 2.x (fees estimated for every write).

The address in `frontend/src/config.ts` is the 0.4.0 deployment (GenVM v0.4) on Studionet:
`0x3BD138A5230dc5bC2ACec0d41d19cA665afE0b39`. The first deployment (GenVM v0.2, `0x13Ad9bC5C0a1fcC19f5C410b6685EB6029893CB5`) no longer works on Studio v0.123.
If you deploy your own, set `VITE_LEASH_ADDRESS` at build time or change `config.ts`; the site calls `info()` at start and
shows a banner when the deployment is not a 0.4.0 build.

Explorer: https://explorer-studio.genlayer.com/address/0x3BD138A5230dc5bC2ACec0d41d19cA665afE0b39

```bash
cd frontend
npm install
npm run dev                # local development
npm run build              # type check and production build into frontend/dist
npm test                   # unit tests (the docs must cover every method and every error the contract raises)
npm run test:e2e           # the browser flows against the real contract on the mock chain (needs Chromium via Playwright)
npm run check:contract     # fails when the generated interface differs from contracts/leash.py
```

* Wallets are discovered with EIP-6963; connect and disconnect really change the wallet permission; a banner offers to
  switch (or add) Studionet when the wallet is on another network.
* Three themes (light, dim, dark), a 3D hero with a flat fallback, and a transaction panel that follows each
  transaction through the consensus phases.
* The list of methods, parameters, errors and constants is generated from the contract
  (`npm run sync:contract`), so the interface cannot drift from it.
* Set `VITE_LEASH_ADDRESS` at build time to use another deployment.

See `frontend/README.md` for details and `frontend/tests/e2e/README.md` for the browser tests.

## Limitations

* Duplicate protection is by evidence address, not by meaning: an agent can describe the same invoice with a different
  page. The seat budget and the window bound that damage; they do not remove it.
* The steering tripwire is a list of phrases. A cleverly worded text can pass it and fool the model; the limits and the
  human veto are the real defence.
* The window length cannot be changed after a mandate is opened.
* A strike is also counted when the owner or the guardian vetoes for a reason that has nothing to do with the agent;
  the owner can clear strikes with `reset_seat`.
* Evidence drift is information, not a verdict: pages change for innocent reasons, so a rule on it would let watchers
  farm rewards.
* An audit that upholds a challenge sends the reward on; its fee estimate comes from a simulation of the audit, and the
  model's answer in the real round can differ from the simulated one. The live script reports it if that ever fails.
* `solvency()` walks all mandates and is meant for tests and small deployments.
* The model only sees the first 4000 characters of visible text of the evidence page.
* Studionet is a test network; a mainnet deployment would need a review of the validator slack numbers and of the model
  prompt against the validators' actual models.

## Layout

```
contracts/leash.py        the contract
frontend/                 the web app and its documentation
tests/direct/             the local test suite (pytest)
scripts/                  deploy, keys, live run, ABI gate, receipt reader, setup, run-all
rehearsal/                offline rehearsal of the live run (stub network, fast clock)
.devcontainer/            GitHub Codespaces setup
.github/workflows/        ci (contract, frontend, rehearsal) and live-e2e (live run, commits its report)
abi/leash.abi.json  ABI of the exact runner (checked by CI)
reports/                  reports of live runs and of the local tests
CHANGELOG.md              what changed, release by release
```
