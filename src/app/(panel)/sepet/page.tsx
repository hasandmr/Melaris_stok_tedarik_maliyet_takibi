import { CartView } from "@/components/cart/cart-view";

export default function SepetPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Sepetim</h1>
        <p className="text-sm text-muted-foreground">
          Onaylanan sipariş kalemleri depoya giriş hareketi olarak kaydedilir.
        </p>
      </div>
      <CartView />
    </div>
  );
}
