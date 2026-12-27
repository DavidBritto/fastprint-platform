import { ConfigPanel } from "../../src/ui/ConfigPanel";
import { Shell } from "../../src/ui/Shell";

export const dynamic = "force-dynamic";

export default function ConfigPage() {
  return (
    <Shell>
      <ConfigPanel />
    </Shell>
  );
}
