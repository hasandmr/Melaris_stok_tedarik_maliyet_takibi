export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--melaris-canvas)] px-4 py-10">
      <div className="mb-8 flex flex-col items-center gap-3">
        {/* next/image yok — yayın ortamında optimize hatasını ele */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/melaris-logo.png"
          alt="Melaris Halı"
          width={220}
          height={72}
          className="h-14 w-auto"
        />
        <p className="max-w-sm text-center text-sm text-muted-foreground">
          Tedarik, depo, stok ve maliyet yönetimi
        </p>
      </div>
      <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-none">
        {children}
      </div>
    </div>
  );
}
