/**
 * Birincil sahip e-postası — yalnızca sunucu tarafında.
 * İstemciye sabit e-posta gömülmez; karşılaştırma sunucuda veya id ile yapılır.
 */
function primaryOwnerEmail(): string {
  return (process.env.PRIMARY_OWNER_EMAIL ?? "mcdnms27@gmail.com")
    .trim()
    .toLowerCase();
}

export function isPrimaryOwner(email: string | null | undefined): boolean {
  const owner = primaryOwnerEmail();
  if (!owner) return false;
  return (email ?? "").trim().toLowerCase() === owner;
}
