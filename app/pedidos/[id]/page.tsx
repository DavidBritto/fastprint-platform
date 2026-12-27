import { OrderDetail } from "../../../src/ui/OrderDetail";
import { Shell } from "../../../src/ui/Shell";

export const dynamic = "force-dynamic";

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Shell>
      <OrderDetail id={id} />
    </Shell>
  );
}
