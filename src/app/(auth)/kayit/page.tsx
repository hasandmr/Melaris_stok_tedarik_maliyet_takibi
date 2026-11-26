import { redirect } from "next/navigation";

/** Açık kayıt kapalı — kullanıcılar panelden oluşturulur. */
export default function KayitPage() {
  redirect("/giris");
}
