# Changelog

All notable changes to Leash. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
A release number (2.0.0) names the repository; the contract reports its own build (`info().version`, 0.4.0, the build
for GenVM v0.4).

## [2.0.0] - 2026-12-05 (milestone 2, contract build 0.4.0)

Deployed on Studionet at `0x3BD138A5230dc5bC2ACec0d41d19cA665afE0b39` (chain 61999).

This release moves Leash to Studio v0.123 / Consensus v0.6 / GenVM v0.4 and closes two limitations of the first release.
**The first deployment (GenVM v0.2) has to be replaced**: Studio removes v0.2 support, reads and writes, after the
transition period. Deploy build 0.4.0 and update the address (see "Migration").

### Added (contract)

- **AI approvals are bound to the policy text.** `set_policy` bumps the policy revision, and an approval the AI gave
  under an older revision *lapses*: `execute` refuses it, `challenge` refuses it, anyone can close it with
  `expire_request`, and the agent files the request again so it is judged under the new text. Human approvals
  (owner, guardian) are not affected. Sending the policy that is already in force is a no-op, so it cannot lapse
  approvals by accident. (Closes the limitation "a request approved under an old policy stays approved".)
- **Circuit breaker.** `set_breaker(id, strike_limit)` (0 = off, 1 to 10) and `reset_seat(id, who)`. A strike is counted
  when an approved request of the seat is vetoed (by the owner, the guardian or an upheld audit) and when its purpose
  text tries to steer the reviewer. At the limit the seat is suspended: it cannot file requests, its open requests lapse
  (reason `breaker`) and anyone can close them. Turning the breaker on suspends seats that are already over the limit.
  Only the owner lifts a suspension; granting a new budget does not.
- **Two-step ownership transfer.** `offer_ownership(id, to)` (an empty `to` withdraws the offer) and
  `accept_ownership(id)`. Offers last seven days; the heir cannot be the owner, the guardian, the contract or an active
  seat holder, and the checks run again at acceptance. (Closes the limitation "ownership cannot be transferred".)
- **Keeper batches.** `execute_many(ids)` and `expire_many(ids)` settle up to twelve requests in one transaction. Each
  request goes through exactly the checks of the single call (the checks of `execute` and `expire_request` run before
  their first write, so a skipped request changes nothing); duplicates and unknown ids are skipped; a batch where nothing
  could be settled is refused.
- **Evidence drift.** The audit stores `drift` when the digest of the evidence page differs from the one stored by the
  review. It is shown to everybody and never decides an audit.
- **`info()`** reports name, build, GenVM line, features and limits. Every request row has `lapse` (`""`, `time`,
  `ended`, `seat`, `breaker`, `policy`), mandate rows have `strike_limit`, `pending_owner`, `offer_until`, seat rows have
  `strikes` and `tripped`, `allowance_of` has `suspended`.

### Changed (contract)

- **GenVM v0.4 port.** Header `# v0.4.0` with the v0.4 `py-genlayer` runner; `import genlayer as gl`;
  `gl.contract.Contract`, `gl.storage.allow` / `DynArray` / `TreeMap`; `gl.vm.run_nondet` instead of
  `run_nondet_unsafe`.
- **The model's reply is read as text** and parsed by the contract (a reply in a code fence or with text around the JSON
  still counts). Anything the node cannot turn into an answer is one error, `[LLM_ERROR] the reviewer could not be
  reached`, instead of an exception from inside the SDK.
- `challenge` refuses a stale approval (the bond would only be locked until somebody closes the request).
- `_join` (the per-address mandate index) uses a membership map: O(log n) instead of a scan.
- `expire_request` and `execute` were refactored into `_expire` / `_pay` (same checks, same order, plus the new lapse
  reason) so the batch methods reuse them.

### Added (tooling and tests)

- `scripts/abi.py`: ABI release gate generated against the exact runner (`genvm-lint validate/schema` cannot unpack
  GenVM v0.4 `.zip` runners); `abi/leash.abi.json` is committed and checked in CI.
- `tests/direct/test_milestone.py` (52 tests): policy binding, ownership transfer, keeper batches (a batch equals single
  calls), circuit breaker, evidence drift, `info()`, model reply formats. The random walk (`test_fuzz.py`) also uses the
  new methods and checks new invariants (seats, strikes, lapse reasons, offers, mandate lists).
- Live script `scripts/e2e.mjs`: five new scenarios (`migration`, `policy`, `keeper`, `ownership`, `breaker`), Consensus
  v0.6 fee estimation per call (simulation for calls that send money, fixed execution budget for the AI-backed ones),
  fee buffers for every account, network detection (`sim_getFeeConfig`), the build check, a net-fee check on withdrawals
  (0 to 0.01 GEN), deploy outcome check. Reports are committed to the repository.
- `rehearsal/`: the stub network enforces fees, reports chain 61999 and `sim_getFeeConfig`; a preloaded fast clock skips
  waits instead of sleeping them; the stub no longer depends on a file outside the repository.
- GitHub Actions: `ci.yml` (contract, frontend, rehearsal) and `live-e2e.yml` (live run, commits its report).
  `scripts/run-all.sh` gained the ABI gate and `COMMIT_REPORTS=1`.
- `scripts/make-demo.sh` records the in-site walkthrough (`frontend/tests/e2e/demo-video.mjs`).

### Changed (tooling)

- Pinned: `genlayer-test==0.30.0`, `genlayer-py==0.19.0`, `genvm-linter==0.11.0`, `genlayer-js ^2.1.0` (2.2.0),
  runner `v0.6.0-rc16` (`GENVM_VERSION`, also set in the dev container and in `conftest.py`).
- `conftest.py` re-serialises the direct runner's model mock to JSON text, the wire format of the real node (the v0.4
  SDK refuses a parsed object: "JSON result is not text"), and resets the SDK's contract registry between deployments.
- `keys.mjs` funds 3 / 1 / 1 GEN (fees); `deploy.mjs` estimates fees and fails when the deploy finishes with an error.
- `.gitignore` no longer hides `reports/`: reports are meant to be committed.

### Added (web app)

- Screens for the new features: circuit breaker panel and strike column with a *Suspended* status and a reset button
  (Seats, Manage), ownership handover panel and the heir's accept banner, keeper bar (*Pay N ready*, *Close N lapsed*)
  on the Requests tab, lapse reasons on the request page, drift notice on audits.
- A deployment check: the app calls `info()` and shows a banner when the deployment is an older build.
- **In-site walkthrough** at `/demo` (and on the home page): a recording of the real app on the real contract with
  captions, chapters and a text track.
- Docs: *What is new in 2.0*, sections in the owner, watcher and lifecycle guides, new rows in the threat table, 7 new
  method entries and 15 new error explanations (unit tests keep the docs in step with the contract).

### Changed (web app)

- `genlayer-js` 2.x: every write carries fees (`feesFor` in `src/lib/client.ts`); calls with list arguments.
- Request actions follow the contract's lapse rules (`lapseOf`); a stale approval cannot be challenged in the UI either.
- The browser mock chain speaks the v2 consensus ABI and the fee RPCs and refuses a write without fees.

### Fixed

- The rehearsal stub started `pytest` through `. /home/claude/env.sh`, a file that exists only in the author's
  environment; it now runs anywhere.
- Tests reached into `genlayer.gl.vm`, a module path that does not exist in the v0.4 SDK.

### Verification (what was actually run for this release)

- **Live run on Studionet** against `0x3BD138A5230dc5bC2ACec0d41d19cA665afE0b39` on 2026-12-05 (`reports/leash-e2e-2026-12-05T13-41-14.md`): 12 scenarios,
  **335 of 335 checks passed, 0 failed, 173 transactions**, Studio v0.123 detected (`sim_getFeeConfig`), chain 61999,
  `info()` reports build 0.4.0. All five features were exercised on the network: the lapse of an AI approval after a policy
  change, `execute_many` paying two requests in one transaction, the ownership offer and acceptance, and the circuit breaker
  tripping on a steering purpose and being reset by the owner.
- Local contract suite on runner `v0.6.0-rc16` with `genlayer-test 0.30.0`: 584 tests plus 13 random walks, all passing;
  `genvm-lint lint` clean; `scripts/abi.py --check` up to date (36 public methods).
- Offline rehearsal of the live script: 12 scenarios, 334 of 334 checks (`reports/rehearsal-2.0.0/`). It is not a network
  run; it is what the live run was prepared with.
- Web app: typecheck, 10 unit tests and build pass; browser flows on the real contract behind the mock chain pass
  (`selftest`, `wallet-flows`, `app-flows`, `milestone-flows`).

What the live run taught (changes made after it):

- A write estimates about 0.4 GEN of protocol fee (the unused part is refunded later), so every account needs a free
  balance of that size; documented in the README and in the wallet page of the docs.
- The public endpoint rate-limits (about 60 requests a minute, 500 an hour): the live script now paces its requests and
  retries on 429/5xx and malformed replies (`retryNet`).
- Refunds of earlier fee deposits land while a later balance is being measured, so the "net fee" check of a withdrawal
  has a wide lower bound; its upper bound (0.01 GEN) is the check that matters.
- `cloudpickle` is a requirement of the local suite (the closure round-trip test imports it).

### Migration

1. `pip install -r requirements.txt && npm install` (new pins).
2. Deploy: `OWNER_KEY=0x... node scripts/deploy.mjs` (fees are estimated for you). Put the address into
   `frontend/src/config.ts` or build with `VITE_LEASH_ADDRESS`.
3. Mandates of the old deployment (`0x13Ad9bC5C0a1fcC19f5C410b6685EB6029893CB5`) cannot be moved; withdraw from them
   while reads still work, then open new ones on `0x3BD138A5230dc5bC2ACec0d41d19cA665afE0b39`.

### Known limitations

See "Limitations" in the README. New in this release: the audit's fee estimate comes from a simulation and can differ
from the real round; a strike is also counted for a veto that is not the agent's fault (`reset_seat` clears it);
the live run used the real model on Studionet, whose answers vary, so the scenarios that need an AI approval accept an
escalation approved by the owner and say so in the report.

## [1.0.0] - 2026-10 (first release)

The first accepted version: deterministic shell, AI review that can only lower what the shell allows, human veto,
watchers with bonds and a stricter audit, mandates, seats, payees, rolling window, evidence rules, 545 local tests, a
live Studionet script, an offline rehearsal and the web app with its documentation.
