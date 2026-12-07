/**
 * Birincil sahip e-postası — yalnızca sunucu tarafında, env ile.
 * Sabit e-posta gömülmez; PRIMARY_OWNER_EMAIL yoksa ek koruma uygulanmaz
 * (kullanıcı zaten kendi rolünü/durumunu düşüremez).
 */
function primaryOwnerEmail(): string {
  return (process.env.PRIMARY_OWNER_EMAIL ?? "").trim().toLowerCase();
}

export function isPrimaryOwner(email: string | null | undefined): boolean {
  const owner = primaryOwnerEmail();
  if (!owner) return false;
  return (email ?? "").trim().toLowerCase() === owner;
}
