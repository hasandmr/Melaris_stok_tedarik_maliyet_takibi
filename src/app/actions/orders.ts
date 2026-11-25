"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { canAccessPanel, getCurrentProfile } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
export type OrderActionState = { error?: string; success?: string };

const itemSchema = z.object({
  productId: z.string().uuid(),
  quantity: z.number().positive(),
  unitPrice: z.number().min(0),
  name: z.string(),
});

const placeSchema = z.object({
  note: z.string().trim().max(500).optional().nullable(),
  items: z.array(itemSchema).min(1, "Sepet boş"),
});

export async function placeOrderAction(input: {
  note?: string | null;
  items: Array<{
    productId: string;
    quantity: number;
    unitPrice: number;
    name: string;
  }>;
}): Promise<OrderActionState> {
  const profile = await getCurrentProfile();
  if (!profile || !canAccessPanel(profile) || !isSupabaseConfigured()) {
    return { error: "Bu işlem için yetkiniz yok." };
  }

  const parsed = placeSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Geçersiz sepet" };
  }

  const orderTag = `SIP-${Date.now().toString(36).toUpperCase()}`;
  const noteBase = parsed.data.note?.trim()
    ? `${orderTag} · ${parsed.data.note.trim()}`
    : orderTag;

  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();

  let ok = 0;
  const errors: string[] = [];

  for (const item of parsed.data.items) {
    const { error: rpcError } = await supabase.rpc("apply_stock_movement", {
      p_product_id: item.productId,
      p_movement_type: "in",
      p_quantity: item.quantity,
      p_unit_price: item.unitPrice,
      p_note: `${noteBase} · ${item.name}`,
      p_moved_at: new Date().toISOString(),
      p_reverses_movement_id: null,
      p_adjustment_sign: 1,
    });

    if (rpcError) {
      // RPC yoksa veya hata: service role ile sadece RPC eksikse değil —
      // siparişte RLS/yetki hatasında escalate etme; ürün bazlı hata topla
      const msg = (rpcError.message ?? "").toLowerCase();
      const missing =
        rpcError.code === "PGRST202" ||
        msg.includes("could not find the function") ||
        (msg.includes("apply_stock_movement") && msg.includes("does not exist"));

      if (!missing) {
        errors.push(`${item.name}: ${rpcError.message}`);
        continue;
      }

      // RPC yok — admin client ile güvenli yazım (oturum zaten onaylı)
      const { createAdminClient } = await import("@/lib/supabase/admin");
      const admin = createAdminClient();
      const { data: product } = await admin
        .from("products")
        .select("*")
        .eq("id", item.productId)
        .maybeSingle();
      if (!product) {
        errors.push(`${item.name}: ürün yok`);
        continue;
      }
      const qty = item.quantity;
      const unit = item.unitPrice;
      const total = Math.round(qty * unit * 100) / 100;
      const newStock = Number(product.stock_qty) + qty;
      const { data: created, error: iErr } = await admin
        .from("stock_movements")
        .insert({
          product_id: product.id,
          supplier_id: product.supplier_id,
          movement_type: "in",
          quantity: qty,
          unit_price: unit,
          total_amount: total,
          product_name_snapshot: product.name,
          note: `${noteBase} · ${item.name}`,
          moved_at: new Date().toISOString(),
          created_by: profile.id,
          stock_effect: qty,
        })
        .select("id")
        .single();
      if (iErr || !created) {
        errors.push(`${item.name}: kayıt yazılamadı`);
        continue;
      }
      await admin
        .from("products")
        .update({ stock_qty: newStock })
        .eq("id", product.id);
    }
    ok += 1;
  }

  revalidatePath("/siparislerim");
  revalidatePath("/stok");
  revalidatePath("/dashboard");
  revalidatePath("/katalog");
  revalidatePath("/hesap-ozeti");
  revalidatePath("/urunler");

  if (ok === 0) {
    return {
      error: errors[0] ?? "Sipariş kaydedilemedi.",
    };
  }
  if (errors.length) {
    return {
      success: `${orderTag}: ${ok} kalem alındı, ${errors.length} hata.`,
    };
  }
  return { success: `${orderTag} oluşturuldu · ${ok} kalem depoya giriş yapıldı.` };
}
