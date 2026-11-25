import { redirect } from "next/navigation";
import { canAccessPanel, getCurrentProfile } from "@/lib/auth";

export default async function HomePage() {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/giris");
  if (!canAccessPanel(profile)) redirect("/onay-bekleniyor");
  redirect("/dashboard");
}
