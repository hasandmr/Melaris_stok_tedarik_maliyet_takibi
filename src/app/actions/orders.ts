"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { canAccessPanel, getCurrentProfile } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";

export type OrderActionState = { error?: string; success?: string };

const itemSchema = z.object({
  productId: z.string().uuid(),
  quantity: z.number().positive(),
  unitPrice: z.number().min(0).optional(),
  name: z.string().optional(),
});

const placeSchema = z.object({
  note: z.string().trim().max(500).optional().nullable(),
  items: z.array(itemSchema).min(1, "Sepet boş"),
});

function isStockRpcMissing(error: { message?: string; code?: string } | null) {
  if (!error) return false;
  const msg = (error.message ?? "").toLowerCase();
  const code = (error.code ?? "").toUpperCase();
  if (code === "PGRST202" || code === "42883") return true;
  return (
    msg.includes("could not find the function") ||
    (msg.includes("apply_stock_movement") && msg.includes("does not exist"))
  );
}

/** Canlı DB’de stock_effect kolonu olmayabilir — yoksa sade kayıt yaz. */
async function insertStockIn(params: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  admin: any;
  product: {
    id: string;
    name: string;
    supplier_id: string;
    stock_qty: number;
    purchase_price: number;
  };
  quantity: number;
  unitPrice: number;
  note: string;
  userId: string;
  movedAt: string;
}) {
  const total =
    Math.round(params.quantity * params.unitPrice * 100) / 100;
  const base = {
    product_id: params.product.id,
    supplier_id: params.product.supplier_id,
    movement_type: "in" as const,
    quantity: params.quantity,
    unit_price: params.unitPrice,
    total_amount: total,
    product_name_snapshot: params.product.name,
    note: params.note,
    moved_at: params.movedAt,
    created_by: params.userId,
  };

  let { data: created, error } = await params.admin
    .from("stock_movements")
    .insert({ ...base, stock_effect: params.quantity })
    .select("id")
    .single();

  if (error && /stock_effect/i.test(error.message ?? "")) {
    ({ data: created, error } = await params.admin
      .from("stock_movements")
      .insert(base)
      .select("id")
      .single());
  }

  if (error || !created) {
    return { error: error?.message ?? "Kayıt yazılamadı" };
  }

  const newStock = Number(params.product.stock_qty) + params.quantity;
  const { error: uErr } = await params.admin
    .from("products")
    .update({ stock_qty: newStock })
    .eq("id", params.product.id)
    .eq("stock_qty", params.product.stock_qty);

  if (uErr) {
    await params.admin.from("stock_movements").delete().eq("id", created.id);
    return { error: "Stok güncellenemedi; tekrar deneyin." };
  }

  return { id: created.id as string };
}

export async function placeOrderAction(input: {
  note?: string | null;
  items: Array<{
    productId: string;
    quantity: number;
    unitPrice?: number;
    name?: string;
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
  const movedAt = new Date().toISOString();

  const { createClient } = await import("@/lib/supabase/server");
  const { createAdminClient } = await import("@/lib/supabase/admin");
  const supabase = await createClient();
  const admin = createAdminClient();

  let ok = 0;
  const errors: string[] = [];

  for (const item of parsed.data.items) {
    // Fiyatı her zaman sunucudaki üründen al (istemci fiyatına güvenme)
    const { data: product, error: pErr } = await admin
      .from("products")
      .select("id, name, supplier_id, stock_qty, purchase_price, is_active")
      .eq("id", item.productId)
      .maybeSingle();

    if (pErr || !product) {
      errors.push(`${item.name ?? item.productId}: ürün bulunamadı`);
      continue;
    }
    if (!product.is_active) {
      errors.push(`${product.name}: pasif ürün`);
      continue;
    }

    const unitPrice = Number(product.purchase_price) || 0;
    const note = `${noteBase} · ${product.name}`;

    // Önce RPC (migration uygulandıysa)
    const { error: rpcError } = await supabase.rpc("apply_stock_movement", {
      p_product_id: product.id,
      p_movement_type: "in",
      p_quantity: item.quantity,
      p_unit_price: unitPrice,
      p_note: note,
      p_moved_at: movedAt,
      p_reverses_movement_id: null,
      p_adjustment_sign: 1,
    });

    if (!rpcError) {
      ok += 1;
      continue;
    }

    if (!isStockRpcMissing(rpcError)) {
      errors.push(`${product.name}: ${rpcError.message}`);
      continue;
    }

    const written = await insertStockIn({
      admin,
      product: {
        id: product.id,
        name: product.name,
        supplier_id: product.supplier_id,
        stock_qty: Number(product.stock_qty),
        purchase_price: unitPrice,
      },
      quantity: item.quantity,
      unitPrice,
      note,
      userId: profile.id,
      movedAt,
    });

    if (written.error) {
      errors.push(`${product.name}: ${written.error}`);
      continue;
    }
    ok += 1;
  }

  revalidatePath("/siparislerim");
  revalidatePath("/stok");
  revalidatePath("/dashboard");
  revalidatePath("/katalog");
  revalidatePath("/satin-alma");
  revalidatePath("/hesap-ozeti");
  revalidatePath("/urunler");
  revalidatePath("/raporlar");

  if (ok === 0) {
    return { error: errors[0] ?? "Sipariş kaydedilemedi." };
  }
  if (errors.length) {
    return {
      success: `${orderTag}: ${ok} kalem alındı; ${errors.length} hata: ${errors[0]}`,
    };
  }
  return {
    success: `${orderTag} oluşturuldu · ${ok} kalem depoya giriş yapıldı.`,
  };
}
