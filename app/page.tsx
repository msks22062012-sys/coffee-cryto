import { Storefront } from "@/components/Storefront";
import { listProducts } from "@/lib/catalog";
import { getProvider } from "@/lib/payments";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const products = await listProducts();
  return <Storefront products={products} provider={getProvider()} />;
}
