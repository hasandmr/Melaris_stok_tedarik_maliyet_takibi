/** İstemci → Route Handler; Server Action RSC yenilemesi / E80 yok. */

export type MutationResult = {
  error?: string;
  success?: string;
  inserted?: number;
  skippedExisting?: number;
  retagged?: number;
  id?: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  preview?: any;
};

export async function runMutation(
  name: string,
  args?: unknown,
): Promise<MutationResult> {
  try {
    const res = await fetch("/api/mutation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, args }),
    });
    const data = (await res.json()) as MutationResult;
    if (!res.ok && !data.error) {
      return { error: "İşlem başarısız." };
    }
    return data;
  } catch {
    return { error: "Bağlantı hatası. Tekrar deneyin." };
  }
}
