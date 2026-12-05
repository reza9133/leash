import { TriangleAlert } from "lucide-react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import { useAsync } from "../lib/hooks";

/** The build this interface was made for (the contract's VERSION). */
export const EXPECTED_BUILD = "0.4.0";

/**
 * A strip under the header when the deployment behind this site is not a current build. A contract written for GenVM v0.2
 * still answers reads for a while but cannot take writes on Studio v0.123+, and it has no info(): that is how it is told
 * apart. Nothing is shown while the site is still loading or when the network is simply unreachable.
 */
export function DeploymentBanner() {
  const info = useAsync(() => api.info(), []);
  const stats = useAsync(() => api.stats(), [], { enabled: !!info.error });
  const old = !!info.error && !!stats.data;
  const other = !!info.data && info.data.version !== EXPECTED_BUILD;
  if (!old && !other) return null;
  return (
    <div className="net-banner" role="status" data-testid="deployment-banner">
      <div className="page net-banner__inner">
        <TriangleAlert size={18} aria-hidden />
        <p>
          {old ? (
            <>
              <strong>This deployment is an older Leash build.</strong> It was written for GenVM v0.2, which Studio v0.123 no longer runs, so writes will fail. Deploy <code>contracts/leash.py</code> (build {EXPECTED_BUILD}) and set <code>VITE_LEASH_ADDRESS</code>.
            </>
          ) : (
            <>
              <strong>Build {info.data?.version}.</strong> This interface was made for build {EXPECTED_BUILD}; some screens may not match the contract.
            </>
          )}{" "}
          <Link to="/docs/whats-new">What changed</Link>
        </p>
      </div>
    </div>
  );
}
