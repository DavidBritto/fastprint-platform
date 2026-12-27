import { Simulator } from "../../src/ui/Simulator";
import { Shell } from "../../src/ui/Shell";

export const dynamic = "force-dynamic";

export default function SimulatorPage() {
  return (
    <Shell>
      <Simulator />
    </Shell>
  );
}
