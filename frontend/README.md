# Leash frontend

React 19, TypeScript (strict), Vite and plain CSS with design tokens. Routing uses hash routes, so the build can be
hosted on any static host.

## Run

```bash
npm install
npm run dev
npm run build        # type check and build
npm test             # unit tests
npm run test:e2e     # browser flows on the real contract (mock chain); needs Chromium: npx playwright install chromium
npm run check:contract
```

`VITE_LEASH_ADDRESS` overrides the contract address at build time. The default is in `src/config.ts`: it is still the
first deployment (GenVM v0.2), so replace it with the address of the 0.4.0 deployment. The app calls `info()` at start
and shows a banner (`src/components/DeploymentBanner.tsx`) when the deployment is an older build.

## Fees (Studio v0.123 / Consensus v0.6)

Every write carries protocol fees. `src/lib/client.ts` (`feesFor`) estimates them with `genlayer-js` 2.x: the calls that
can send money on (`execute`, `execute_many`, `expire_*`, `veto`, `withdraw`, `decide`, `cancel_request`, `audit`) are
simulated, so their message allocations are included; everything else, including the AI-backed `review`, takes the
plain estimate with a fixed execution budget (a simulation would run the model twice). When estimation is not possible
(a legacy endpoint) the write goes out without fees. The browser mock chain refuses a write without fees, like the network.

## The walkthrough video

`bash ../scripts/make-demo.sh` records `tests/e2e/demo-video.mjs` (the real app on the real contract, captions and a
cursor in the picture) and writes the files the site serves into `public/demo/`: `leash-walkthrough.mp4`, `.webm`,
`.jpg`, `.vtt` and `chapters.json`. The page `/demo` and the home page play them (`src/components/DemoPlayer.tsx`).

## Structure

| Path | What it holds |
| --- | --- |
| `src/lib/` | contract client, wallet (EIP-6963), transactions, formatting, validation, themes |
| `src/lib/contract.generated.json` | methods, parameters, errors and constants, generated from `contracts/leash.py` |
| `src/components/` | shell, logo, spinners, gauges, lifecycle diagram, shared UI |
| `src/pages/` | home, dashboard, create, mandate (overview, seats, requests, manage), request, explorer, demo, docs |
| `src/docs/` | page registry, search, the building blocks, method and error descriptions |
| `src/docs/pages/` | one file per documentation page |
| `src/three/` | the 3D hero scene (loaded lazily) |
| `src/styles/` | tokens, base, components, layout, pages, docs |
| `tests/unit/` | unit tests (vitest) |
| `tests/e2e/` | browser tests against the real contract behind a local chain |

## Keeping in step with the contract

`npm run sync:contract` regenerates `src/lib/contract.generated.json` from `../contracts/leash.py`.
`npm run check:contract` exits with 1 when the file is stale. The unit tests fail when a method or an error message
has no entry in `src/docs/methodDocs.ts` or `src/docs/errors.ts`.

## Adding a documentation page

Add an entry to `src/docs/registry.ts` and create `src/docs/pages/<slug>.tsx` that default-exports a component. Use the
helpers in `src/docs/kit.tsx` (`H2`, `H3`, `Note`, `DocTable`, `MethodLink`). Headings need an `id` so they can be linked
and searched.
