import { Suspense } from "react";
import { ChatsInbox } from "../../src/ui/ChatsInbox";
import { Shell } from "../../src/ui/Shell";

export const dynamic = "force-dynamic";

export default function ChatsPage() {
  return (
    <Shell>
      <Suspense fallback={<p className="note">Cargando chats…</p>}>
        <ChatsInbox />
      </Suspense>
    </Shell>
  );
}
