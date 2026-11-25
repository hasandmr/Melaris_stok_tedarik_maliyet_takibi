import { redirect } from "next/navigation";

/** Tedarikçi yönetimi Ürün Kataloğu hub’ında */
export default function TedarikcilerRedirect() {
  redirect("/katalog");
}
