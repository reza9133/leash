import { Link } from "react-router-dom";
import { H2, H3, Lead, MethodLink, Note, DocTable } from "../kit";

export default function Page() {
  return (
    <>
      <Lead>Release 2.0.0 (contract build 0.4.0): Leash moves to GenVM v0.4 and Consensus v0.6, and gains five features that close the limitations of the first release.</Lead>

      <Note tone="warn" title="Redeploy: v0.2 contracts stop working">
        Studio v0.123 runs GenVM v0.4. A contract written for GenVM v0.2 cannot be read or written any more after the transition period, so the earlier Leash deployment has to be replaced by a deployment of this build. <MethodLink name="info" /> tells the two apart: it exists only in build 0.4.0 and newer.
      </Note>

      <H2 id="features">What is new</H2>
      <DocTable>
        <thead>
          <tr>
            <th>Feature</th>
            <th>What it does</th>
            <th>Where</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Approvals bound to the policy</td>
            <td>An AI approval lapses when the owner replaces the policy text. It cannot be paid or challenged; anyone can close it and the agent asks again, so it is judged under the new text. A human approval is not affected.</td>
            <td><MethodLink name="set_policy" />, <MethodLink name="expire_request" /></td>
          </tr>
          <tr>
            <td>Circuit breaker</td>
            <td>A seat is suspended on its own after the owner's number of strikes (a human or audit veto, or an attempt to steer the reviewer). Only the owner lifts it.</td>
            <td><MethodLink name="set_breaker" />, <MethodLink name="reset_seat" /></td>
          </tr>
          <tr>
            <td>Two-step ownership transfer</td>
            <td>The owner offers the mandate for seven days; the heir accepts. Nothing changes before that, and the heir cannot be the guardian or an active seat holder.</td>
            <td><MethodLink name="offer_ownership" />, <MethodLink name="accept_ownership" /></td>
          </tr>
          <tr>
            <td>Keeper batches</td>
            <td>One transaction pays or closes up to twelve requests. Each goes through exactly the checks of a single call. With network fees on every transaction this saves real money.</td>
            <td><MethodLink name="execute_many" />, <MethodLink name="expire_many" /></td>
          </tr>
          <tr>
            <td>Evidence drift</td>
            <td>The audit compares the digest of the evidence page with the digest the review stored and shows when the page changed. It is information only; it never decides an audit.</td>
            <td><MethodLink name="audit" /></td>
          </tr>
          <tr>
            <td>Build information</td>
            <td>The contract reports its build and its limits, and every request row says why an open request ran out of road (<code>lapse</code>).</td>
            <td><MethodLink name="info" />, <MethodLink name="get_request" /></td>
          </tr>
        </tbody>
      </DocTable>

      <H2 id="network">Moving to Studio v0.123</H2>
      <ul>
        <li>The contract header is <code># v0.4.0</code> with the v0.4 <code>py-genlayer</code> runner. The SDK is imported as <code>genlayer as gl</code>, the contract class is <code>gl.contract.Contract</code>, the storage types live in <code>gl.storage</code> and the model call is <code>gl.vm.run_nondet</code>.</li>
        <li>The model's reply is read as text and parsed by the contract itself, so a reply wrapped in a code fence still counts, and anything the node cannot turn into an answer is one error, <code>[LLM_ERROR]</code>.</li>
        <li>Every deploy and write carries protocol fees. This app estimates them for each call: a plain estimate with a generous execution budget for the AI-backed calls, and a simulation for the calls that send money on, so their message allocations are known. A call without fees is refused at submission.</li>
        <li>Every account needs a native GEN buffer for those fees on top of what it deposits.</li>
      </ul>

      <H2 id="behaviour">What changes for the people who use it</H2>
      <H3 id="owners">Owners</H3>
      <p>Replacing the policy now also lapses the AI approvals given under the old text; the agents file those requests again. Setting the same text again changes nothing. See <Link to="/docs/guide-owner">the owner guide</Link> for the breaker and the handover.</p>
      <H3 id="agents">Agents</H3>
      <p>A suspended seat cannot file requests and loses what it had open. Steering text in a purpose is both a refusal and a strike.</p>
      <H3 id="watchers">Watchers and keepers</H3>
      <p>A stale approval cannot be challenged any more (the bond would only be locked); close it instead. The <em>Requests</em> tab offers the batch buttons.</p>

      <H2 id="tests">How it is tested</H2>
      <p>The local suite runs against the exact runner Studionet executes. The new features have their own tests, including adversarial ones, and the random-walk test now uses the new methods too. A live run is available as a script; see <Link to="/docs/testing">Testing</Link>.</p>
    </>
  );
}
