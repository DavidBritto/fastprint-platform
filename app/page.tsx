import { Dashboard } from "../src/ui/Dashboard";
import { Shell } from "../src/ui/Shell";

export const dynamic = "force-dynamic";

export default function HomePage() {
  return (
    <Shell>
      <Dashboard />
    </Shell>
  );
}
