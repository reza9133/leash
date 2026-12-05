import { H2, Lead, Note } from "../kit";
import { CodeBlock } from "../../components/ui";

export default function Page() {
  return (
    <>
      <Lead>The contract is tested against the real GenLayer SDK without a network. The frontend is tested against the real contract behind a local stand-in for the chain.</Lead>

      <H2 id="contract">The contract</H2>
      <p>
        Python tests run the contract in the GenLayer direct runner. They cover text cleaning, every validation edge, review outcomes for each verdict and risk, limits and the rolling window,
        challenges and audits, the validator acceptance rule, adversarial inputs and a random walk that checks the books after every call.
      </p>
      <CodeBlock lang="bash" code={`pip install -r requirements.txt     # genlayer-test 0.30.0, genlayer-py 0.19.0, genvm-linter 0.11.0
export GENVM_VERSION=v0.6.0-rc16       # the runner Studionet executes (the suite also pins it itself)
python3 -m pytest -q                   # about 600 tests, including the random walks
genvm-lint lint contracts/leash.py     # static safety rules
python3 scripts/abi.py --check         # ABI of the exact runner; fails when abi/leash.abi.json is stale`} />
      <p>
        The suite runs the contract on the very runner Studionet executes. <code>genvm-lint validate</code> and <code>schema</code> cannot unpack GenVM v0.4 runners yet, so <code>scripts/abi.py</code> generates the ABI the way the SDK does it. The random walk now also uses ownership transfers, keeper batches, the circuit breaker and policy changes, and checks after every call that seats, strikes, lapse reasons and the books stay consistent.
      </p>

      <H2 id="live">The live run</H2>
      <p>
        <code>scripts/e2e.mjs</code> runs twelve scenarios against Studionet with a report that updates after every transaction. It estimates Consensus v0.6 fees for each call, tops every account up with a fee buffer, and checks what a withdrawal cost. <code>bash rehearsal/run.sh</code> runs the same script offline against the real contract in the local runner with a scripted model and a sped-up clock; it checks the script, not the network.
      </p>
      <CodeBlock lang="bash" code={`npm run keys                 # test accounts in .env, funded through the simulator
bash scripts/run-all.sh      # lint, ABI, local tests, live run, summary in reports/
bash rehearsal/run.sh        # the same live script, offline`} />

      <H2 id="frontend">The frontend</H2>
      <CodeBlock
        lang="bash"
        code={`cd frontend
npm install
npm run check:contract   # the generated interface matches contracts/leash.py
npm run build            # type check and production build
npm test                 # unit tests`}
      />
      <ul>
        <li><strong>Interface drift:</strong> <code>check:contract</code> fails when the methods, parameters, errors or constants in the contract differ from what the app uses. The unit tests also fail when a method or an error message has no documentation.</li>
        <li><strong>End to end:</strong> <code>tests/e2e</code> starts the real contract in the direct runner behind a JSON-RPC server that speaks the same protocol as the network, with mock EIP-6963 wallets. Playwright drives the built app through creating a mandate, seats, a request, a review, a challenge, an audit and a payment, and through wallet discovery, connect, disconnect, account change and network switching.</li>
      </ul>

      <Note title="What is not tested here">
        These runs do not touch the public Studionet. A final pass against the live network is the owner's to run with test funds.
      </Note>
    </>
  );
}
