/** İlk kurulum sahibi — kendi kendini düşüremez / silemez. */
export const PRIMARY_OWNER_EMAIL = "mcdnms27@gmail.com";

export function isPrimaryOwner(email: string | null | undefined): boolean {
  return (email ?? "").trim().toLowerCase() === PRIMARY_OWNER_EMAIL;
}
