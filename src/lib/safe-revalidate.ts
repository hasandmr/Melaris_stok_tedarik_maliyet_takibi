/**
 * Yayın ortamında revalidatePath → mevcut sayfanın RSC yeniden çizimi
 * tutarlı şekilde digest E80 ile çöküyordu. Sayfalar zaten cookie/dinamik
 * olduğu için her ziyarette taze veri alır; burada bilerek no-op.
 */
export function safeRevalidate(..._paths: string[]) {
  void _paths;
}
