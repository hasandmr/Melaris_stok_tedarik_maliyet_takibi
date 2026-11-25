import { redirect } from "next/navigation";

/** Eski Stok İndirme → İade Takip */
export default function StokIndirmeRedirect() {
  redirect("/iade-takip");
}
