// Who may do what, and when a request has run out of road. These mirror the contract's own checks
// (_role, _stale, execute, challenge, ...) so the interface only offers actions that can succeed.
import { sameAddr } from "./format";
import { BY, OPEN_STATES, S } from "./types";
import type { DelegateRow, Lapse, MandateRow, RequestRow, Role } from "./types";

export function seatOf(m: MandateRow, who?: string | null): DelegateRow | undefined {
  if (!who) return undefined;
  return m.delegates.find((d) => sameAddr(d.who, who));
}

export function roleOf(m: MandateRow, who?: string | null): Role {
  if (!who) return "none";
  if (sameAddr(m.owner, who)) return "owner";
  if (m.guardian && sameAddr(m.guardian, who)) return "guardian";
  if (seatOf(m, who)) return "seat";
  return "none";
}

export const ROLE_LABEL: Record<Role, string> = { owner: "Owner", guardian: "Guardian", seat: "Agent seat", none: "Watcher" };

/** Why an open request ran out of road, or "". The same rules as the contract's _lapse: the mandate ended, the seat was
 *  revoked, the circuit breaker suspended the seat, the AI approved it under a policy text that was replaced since, or
 *  nobody acted before the deadline. The row's own `lapse` (computed by the contract when the row was read) counts too. */
export function lapseOf(r: RequestRow, m: MandateRow, now: number): Lapse {
  if (!OPEN_STATES.includes(r.state)) return "";
  if (r.lapse) return r.lapse;
  const seat = seatOf(m, r.delegate);
  if (m.expires_at !== 0 && now >= m.expires_at) return "ended";
  if (!seat || !seat.active) return "seat";
  if (seat.tripped) return "breaker";
  if ((r.state === S.APPROVED || r.state === S.CHALLENGED) && r.decided_by === BY.ai && r.policy_rev !== m.policy_rev) return "policy";
  if (r.state === S.PENDING || r.state === S.ESCALATED) return now >= r.decide_by ? "time" : "";
  return now >= r.ready_at + m.exec_grace ? "time" : "";
}

/** Has an open request run out of road? (see lapseOf) */
export function isStale(r: RequestRow, m: MandateRow, now: number): boolean {
  return lapseOf(r, m, now) !== "";
}

export const LAPSE_TEXT: Record<Exclude<Lapse, "">, string> = {
  time: "Nobody acted before the deadline.",
  ended: "The mandate has ended.",
  seat: "The seat was revoked.",
  breaker: "The circuit breaker suspended the seat.",
  policy: "The owner replaced the policy after the AI approved this request.",
};

export interface ActionState {
  /** The user can press it now. */
  enabled: boolean;
  /** Why it is not available, or a hint that explains when it will be. */
  reason?: string;
}

export interface RequestActions {
  review: ActionState;
  cancel: ActionState;
  decide: ActionState;
  veto: ActionState;
  execute: ActionState;
  expire: ActionState;
  challenge: ActionState;
  audit: ActionState;
}

const off = (reason?: string): ActionState => ({ enabled: false, reason });
const on: ActionState = { enabled: true };

export function requestActions(r: RequestRow, m: MandateRow, me: string | null | undefined, now: number): RequestActions {
  const role = roleOf(m, me);
  const staff = role === "owner" || role === "guardian";
  const isAgent = !!me && sameAddr(r.delegate, me);
  const lapse = lapseOf(r, m, now);
  const stale = lapse !== "";
  const live = !m.paused && !(m.expires_at !== 0 && now >= m.expires_at);
  const open = OPEN_STATES.includes(r.state);

  const none: RequestActions = {
    review: off("This request is closed."),
    cancel: off("This request is closed."),
    decide: off("This request is closed."),
    veto: off("This request is closed."),
    execute: off("This request is closed."),
    expire: off("This request is closed."),
    challenge: off("This request is closed."),
    audit: off("This request is closed."),
  };
  if (!open) return none;

  const a: RequestActions = {
    review: off("Only a pending request can be reviewed."),
    cancel: off(),
    decide: off("Only an escalated request waits for a decision."),
    veto: off("Only an approved or challenged request can be vetoed."),
    execute: off("Only an approved request can be paid."),
    expire: stale ? on : off("Nothing has expired yet."),
    challenge: off("Only an approval given by the AI can be challenged."),
    audit: off("Only a challenged request can be audited."),
  };

  // cancel: the delegate who filed it, before it is paid
  if ([S.PENDING, S.ESCALATED, S.APPROVED].includes(r.state)) a.cancel = isAgent ? on : off("Only the agent who filed the request can withdraw it.");
  else a.cancel = off("A challenged request cannot be withdrawn until the audit ends.");

  if (r.state === S.PENDING) {
    a.review = stale ? off("The request is stale. Close it instead.") : live ? on : off("The mandate is paused or has ended.");
  }
  if (r.state === S.ESCALATED) {
    a.decide = !staff ? off("Only the owner or the guardian can decide.") : stale ? off("The request is stale. Close it instead.") : on;
  }
  if (r.state === S.APPROVED || r.state === S.CHALLENGED) {
    a.veto = staff ? on : off("Only the owner or the guardian can veto.");
  }
  if (r.state === S.APPROVED) {
    if (lapse === "policy") a.execute = off("The policy changed after the AI approved this. Close it; the agent can ask again.");
    else if (lapse === "breaker") a.execute = off("The seat is suspended by the circuit breaker. Close the request.");
    else if (now < r.ready_at) a.execute = off("The approval is still in its waiting time.");
    else if (now >= r.ready_at + m.exec_grace) a.execute = off("The approval is no longer payable. Close it.");
    else a.execute = live ? on : off("The mandate is paused or has ended.");

    if (r.decided_by !== BY.ai) a.challenge = off("Only approvals given by the AI can be challenged.");
    else if (stale) a.challenge = off("The approval is stale. Close it instead.");
    else if (r.challenged) a.challenge = off("This approval has been challenged before.");
    else if (now >= r.ready_at) a.challenge = off("The waiting time is over.");
    else if (isAgent || staff) a.challenge = off("The agent, the owner and the guardian cannot challenge.");
    else a.challenge = on;
  }
  if (r.state === S.CHALLENGED) {
    a.audit = stale ? off("The request is stale. Close it instead.") : on;
  }
  return a;
}
