# Reports

| Folder | What it is |
| --- | --- |
| `history-1.0.0/` | The live run of the first release on Studionet (GenVM v0.2): 232 of 232 checks, 122 transactions, 2026-10-26. |
| `rehearsal-2.0.0/` | The offline rehearsal of the 2.0.0 live script: the same `scripts/e2e.mjs`, twelve scenarios, against a stub network that runs the real contract in the local test runner with a scripted model. 334 of 334 checks. **It is not a network run**: it checks the script's logic, the fee plumbing and the contract's behaviour, not Studionet or the real model. |
| `leash-e2e-<time>.{html,md,json}` | Live runs on Studionet, written by `node scripts/e2e.mjs` (and committed by `COMMIT_REPORTS=1 bash scripts/run-all.sh` or the `live-e2e` workflow). The live report of 2.0.0 lands here. |
| `summary-<time>.md` | The summary `scripts/run-all.sh` writes for a whole run (lint, ABI, local tests, live run). |

`reports/rehearsal/` is where a local `bash rehearsal/run.sh` writes (ignored by git).
