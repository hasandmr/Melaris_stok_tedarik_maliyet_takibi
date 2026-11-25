import { redirect } from "next/navigation";

/** Eski /urunler → Ürün Kataloğu */
export default async function UrunlerRedirect({
  searchParams,
}: {
  searchParams: Promise<{ supplier?: string }>;
}) {
  const params = await searchParams;
  if (params.supplier) redirect(`/katalog/${params.supplier}`);
  redirect("/katalog");
}
