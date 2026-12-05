import { ArrowRight, BookOpen } from "lucide-react";
import { useDocumentTitle } from "../lib/hooks";
import { PageHead } from "../components/Common";
import { DemoPlayer } from "../components/DemoPlayer";
import { ButtonLink } from "../components/ui";

export default function Demo() {
  useDocumentTitle("Walkthrough");
  return (
    <>
      <PageHead title="Walkthrough" actions={<ButtonLink to="/app" variant="primary" iconAfter={<ArrowRight size={16} />}>Open the app</ButtonLink>}>
        About four minutes with the real app: open a mandate, seat an agent, let the AI review, and see what is new in 2.0.
      </PageHead>
      <div className="page section">
        <DemoPlayer />
        <div className="demo__notes">
          <p>
            The recording uses the real contract behind a local chain with a scripted reviewer, so every screen, every refusal and every number you see is produced by the code in this repository. Nothing is mocked in the interface.
          </p>
          <ButtonLink to="/docs/whats-new" icon={<BookOpen size={16} />}>
            What is new in 2.0
          </ButtonLink>
        </div>
      </div>
    </>
  );
}
