import { redirect } from "next/navigation";
import { canAccessPanel, getCurrentProfile } from "@/lib/auth";

export default async function HomePage() {
  try {
    const profile = await getCurrentProfile();
    if (!profile) redirect("/giris");
    if (!canAccessPanel(profile)) redirect("/onay-bekleniyor");
    redirect("/dashboard");
  } catch (e) {
    // redirect() dışındaki hatalarda girişe düş
    const digest =
      e && typeof e === "object" && "digest" in e
        ? String((e as { digest?: string }).digest ?? "")
        : "";
    if (digest.startsWith("NEXT_REDIRECT")) throw e;
    redirect("/giris");
  }
}
