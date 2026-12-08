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

const DEFAULT_TIMEOUT_MS = 120_000;

export async function runMutation(
  name: string,
  args?: unknown,
  options?: { timeoutMs?: number },
): Promise<MutationResult> {
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch("/api/mutation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, args }),
      signal: ctrl.signal,
    });
    const data = (await res.json()) as MutationResult;
    if (!res.ok && !data.error) {
      return { error: "İşlem başarısız." };
    }
    return data;
  } catch (e) {
    const aborted =
      (e instanceof DOMException && e.name === "AbortError") ||
      (e instanceof Error && e.name === "AbortError");
    if (aborted) {
      return {
        error:
          "İşlem zaman aşımına uğradı. Sunucu kaydı tamamlamış olabilir — Siparişlerim / Kayıt Düzelt’i yenileyip kontrol edin; aynı işlemi hemen tekrarlamayın.",
      };
    }
    return {
      error:
        "Bağlantı hatası. Sunucu kaydı tamamlamış olabilir — sayfayı yenileyip kontrol edin; aynı işlemi hemen tekrarlamayın.",
    };
  } finally {
    clearTimeout(timer);
  }
}
