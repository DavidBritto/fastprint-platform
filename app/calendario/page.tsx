import { CalendarBoard } from "../../src/ui/CalendarBoard";
import { Shell } from "../../src/ui/Shell";

export const dynamic = "force-dynamic";

export default function CalendarPage() {
  return (
    <Shell>
      <CalendarBoard />
    </Shell>
  );
}
