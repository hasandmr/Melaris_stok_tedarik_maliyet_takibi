"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { getCurrentProfile, isAdmin } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import {
  encodeAdjustmentSign,
  parseAdjustmentSign,
  stockEffectFor,
} from "@/lib/stock";
import type { StockMovementType } from "@/types/database";

export type ActionState = { error?: string; success?: string };

/** Yalnızca RPC hiç yoksa service-role yedek; yetki hatalarında asla. */
function isStockRpcMissing(error: { message?: string; code?: string } | null) {
  if (!error) return false;
  const msg = (error.message ?? "").toLowerCase();
  const code = (error.code ?? "").toUpperCase();
  if (code === "PGRST202" || code === "42883") return true;
  return (
    msg.includes("could not find the function") ||
    msg.includes("function public.apply_stock_movement") ||
    (msg.includes("apply_stock_movement") && msg.includes("does not exist"))
  );
}

const createSchema = z.object({
  product_id: z.string().uuid("Ürün seçin"),
  movement_type: z.enum([
    "in",
    "out",
    "return_in",
    "damaged",
    "adjustment",
  ]),
  quantity: z.coerce.number().positive("Miktar 0’dan büyük olmalı"),
  unit_price: z.coerce.number().min(0, "Birim fiyat geçersiz"),
  note: z.string().trim().max(2000).optional().nullable(),
  moved_at: z.string().optional().nullable(),
  adjustment_sign: z.enum(["1", "-1"]).optional(),
});

async function applyViaAdmin(params: {
  userId: string;
  productId: string;
  movementType: StockMovementType;
  quantity: number;
  unitPrice: number;
  note: string | null;
  movedAt: string;
  reversesId?: string | null;
  adjustmentSign?: 1 | -1;
}) {
  const { createAdminClient } = await import("@/lib/supabase/admin");
  const admin = createAdminClient();

  if (params.movementType === "reversal") {
    if (!params.reversesId) throw new Error("Ters kayıt hedefi yok");
    const { data: original, error: oErr } = await admin
      .from("stock_movements")
      .select("*")
      .eq("id", params.reversesId)
      .maybeSingle();
    if (oErr || !original) throw new Error("Orijinal hareket bulunamadı");

    const { data: existingRev } = await admin
      .from("stock_movements")
      .select("id")
      .eq("reverses_movement_id", params.reversesId)
      .eq("movement_type", "reversal")
      .maybeSingle();
    if (existingRev) throw new Error("Bu hareket için ters kayıt zaten var");

    const origEffect =
      typeof original.stock_effect === "number"
        ? Number(original.stock_effect)
        : original.movement_type === "adjustment"
          ? stockEffectFor(
              "adjustment",
              Number(original.quantity),
              parseAdjustmentSign(original.note),
            )
          : stockEffectFor(
              original.movement_type as StockMovementType,
              Number(original.quantity),
            );

    const effect = -origEffect;
    const { data: product, error: pErr } = await admin
      .from("products")
      .select("*")
      .eq("id", original.product_id)
      .maybeSingle();
    if (pErr || !product) throw new Error("Ürün bulunamadı");

    const newStock = Number(product.stock_qty) + effect;
    if (newStock < 0) {
      throw new Error(
        `Yetersiz stok (mevcut: ${product.stock_qty}, etki: ${effect})`,
      );
    }

    const row = {
      product_id: original.product_id,
      supplier_id: original.supplier_id,
      movement_type: "reversal" as const,
      quantity: original.quantity,
      unit_price: original.unit_price,
      total_amount: original.total_amount,
      product_name_snapshot: original.product_name_snapshot,
      note: params.note,
      moved_at: params.movedAt,
      created_by: params.userId,
      reverses_movement_id: original.id,
    };

    const insertPayload = { ...row, stock_effect: effect };
    let { data: created, error: iErr } = await admin
      .from("stock_movements")
      .insert(insertPayload)
      .select("*")
      .single();

    if (iErr && /stock_effect/i.test(iErr.message)) {
      ({ data: created, error: iErr } = await admin
        .from("stock_movements")
        .insert(row)
        .select("*")
        .single());
    }
    if (iErr || !created) throw new Error(iErr?.message || "Hareket yazılamadı");

    const { error: uErr } = await admin
      .from("products")
      .update({ stock_qty: newStock })
      .eq("id", product.id)
      .eq("stock_qty", product.stock_qty);
    if (uErr) throw new Error("Stok güncellenemedi");

    // verify update happened
    const { data: after } = await admin
      .from("products")
      .select("stock_qty")
      .eq("id", product.id)
      .single();
    if (Number(after?.stock_qty) !== newStock) {
      // concurrent update — delete movement and fail
      await admin.from("stock_movements").delete().eq("id", created.id);
      throw new Error("Stok eşzamanlı değişti; tekrar deneyin");
    }

    await admin.from("audit_logs").insert({
      actor_id: params.userId,
      action: "stock_movement.reversal",
      entity_type: "stock_movement",
      entity_id: created.id,
      before_data: { stock_qty: product.stock_qty, original_id: original.id },
      after_data: { stock_qty: newStock, movement_id: created.id },
    });

    return created;
  }

  const sign = params.adjustmentSign ?? 1;
  const effect = stockEffectFor(params.movementType, params.quantity, sign);
  const { data: product, error: pErr } = await admin
    .from("products")
    .select("*")
    .eq("id", params.productId)
    .maybeSingle();
  if (pErr || !product) throw new Error("Ürün bulunamadı");
  if (!product.is_active) throw new Error("Pasif ürün için hareket oluşturulamaz");

  const newStock = Number(product.stock_qty) + effect;
  if (newStock < 0) {
    throw new Error(
      `Yetersiz stok (mevcut: ${product.stock_qty}, istenen: ${Math.abs(effect)})`,
    );
  }

  let note = params.note;
  if (params.movementType === "adjustment") {
    note = encodeAdjustmentSign(params.note, sign);
  }

  const row = {
    product_id: product.id,
    supplier_id: product.supplier_id,
    movement_type: params.movementType,
    quantity: params.quantity,
    unit_price: params.unitPrice,
    total_amount: Math.round(params.quantity * params.unitPrice * 100) / 100,
    product_name_snapshot: product.name,
    note,
    moved_at: params.movedAt,
    created_by: params.userId,
    reverses_movement_id: null,
  };

  const insertPayload = { ...row, stock_effect: effect };
  let { data: created, error: iErr } = await admin
    .from("stock_movements")
    .insert(insertPayload)
    .select("*")
    .single();
  if (iErr && /stock_effect/i.test(iErr.message)) {
    ({ data: created, error: iErr } = await admin
      .from("stock_movements")
      .insert(row)
      .select("*")
      .single());
  }
  if (iErr || !created) throw new Error(iErr?.message || "Hareket yazılamadı");

  const { error: uErr } = await admin
    .from("products")
    .update({ stock_qty: newStock })
    .eq("id", product.id)
    .eq("stock_qty", product.stock_qty);
  if (uErr) {
    await admin.from("stock_movements").delete().eq("id", created.id);
    throw new Error("Stok güncellenemedi");
  }

  const { data: after } = await admin
    .from("products")
    .select("stock_qty")
    .eq("id", product.id)
    .single();
  if (Number(after?.stock_qty) !== newStock) {
    await admin.from("stock_movements").delete().eq("id", created.id);
    throw new Error("Stok eşzamanlı değişti; tekrar deneyin");
  }

  await admin.from("audit_logs").insert({
    actor_id: params.userId,
    action: "stock_movement.create",
    entity_type: "stock_movement",
    entity_id: created.id,
    before_data: { stock_qty: product.stock_qty },
    after_data: {
      stock_qty: newStock,
      movement_type: params.movementType,
      quantity: params.quantity,
      stock_effect: effect,
    },
  });

  return created;
}

export async function createStockMovementAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!isAdmin(profile) || !profile || !isSupabaseConfigured()) {
    return { error: "Stok hareketi yalnızca yönetici tarafından yapılır." };
  }
  const adminProfile = profile;

  const parsed = createSchema.safeParse({
    product_id: formData.get("product_id"),
    movement_type: formData.get("movement_type"),
    quantity: formData.get("quantity"),
    unit_price: formData.get("unit_price"),
    note: formData.get("note") || null,
    moved_at: formData.get("moved_at") || null,
    adjustment_sign: formData.get("adjustment_sign") || "1",
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Geçersiz form" };
  }

  const type = parsed.data.movement_type as StockMovementType;

  const movedAt = parsed.data.moved_at
    ? new Date(parsed.data.moved_at).toISOString()
    : new Date().toISOString();

  try {
    const { createClient } = await import("@/lib/supabase/server");
    const supabase = await createClient();
    const { error: rpcError } = await supabase.rpc("apply_stock_movement", {
      p_product_id: parsed.data.product_id,
      p_movement_type: type,
      p_quantity: parsed.data.quantity,
      p_unit_price: parsed.data.unit_price,
      p_note:
        type === "adjustment"
          ? encodeAdjustmentSign(
              parsed.data.note,
              parsed.data.adjustment_sign === "-1" ? -1 : 1,
            )
          : parsed.data.note,
      p_moved_at: movedAt,
      p_reverses_movement_id: null,
      p_adjustment_sign:
        type === "adjustment" && parsed.data.adjustment_sign === "-1" ? -1 : 1,
    });

    if (!rpcError) {
      revalidatePath("/stok");
      revalidatePath("/urunler");
      revalidatePath("/dashboard");
      revalidatePath("/raporlar");
      revalidateTag("products");
      revalidateTag("stock-tracking");
      return { success: "Stok hareketi kaydedildi." };
    }

    if (!isStockRpcMissing(rpcError)) {
      return { error: rpcError.message || "Stok hareketi kaydedilemedi." };
    }

    // Yalnızca RPC henüz kurulmadıysa service-role yedek
    await applyViaAdmin({
      userId: adminProfile.id,
      productId: parsed.data.product_id,
      movementType: type,
      quantity: parsed.data.quantity,
      unitPrice: parsed.data.unit_price,
      note: parsed.data.note ?? null,
      movedAt,
      adjustmentSign:
        type === "adjustment" && parsed.data.adjustment_sign === "-1" ? -1 : 1,
    });
  } catch (e) {
    return {
      error: e instanceof Error ? e.message : "Stok hareketi kaydedilemedi.",
    };
  }

  revalidatePath("/stok");
  revalidatePath("/urunler");
  revalidatePath("/dashboard");
  revalidatePath("/raporlar");
  revalidateTag("products");
  revalidateTag("stock-tracking");
  return { success: "Stok hareketi kaydedildi." };
}

export async function reverseStockMovementAction(
  movementId: string,
  note?: string,
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!isAdmin(profile) || !isSupabaseConfigured()) {
    return { error: "Ters kayıt yalnızca yönetici tarafından yapılır." };
  }

  try {
    const { createClient } = await import("@/lib/supabase/server");
    const supabase = await createClient();
    const { error: rpcError } = await supabase.rpc("apply_stock_movement", {
      p_product_id: "00000000-0000-0000-0000-000000000000",
      p_movement_type: "reversal",
      p_quantity: 1,
      p_unit_price: 0,
      p_note: note ?? "Ters kayıt",
      p_moved_at: new Date().toISOString(),
      p_reverses_movement_id: movementId,
      p_adjustment_sign: 1,
    });

    if (!rpcError) {
      revalidatePath("/stok");
      revalidatePath("/urunler");
      revalidatePath("/dashboard");
      revalidatePath("/raporlar");
      revalidateTag("products");
      revalidateTag("stock-tracking");
      return { success: "Ters kayıt oluşturuldu." };
    }

    if (!isStockRpcMissing(rpcError)) {
      return { error: rpcError.message || "Ters kayıt oluşturulamadı." };
    }

    await applyViaAdmin({
      userId: profile!.id,
      productId: "00000000-0000-0000-0000-000000000000",
      movementType: "reversal",
      quantity: 1,
      unitPrice: 0,
      note: note ?? "Ters kayıt",
      movedAt: new Date().toISOString(),
      reversesId: movementId,
    });
  } catch (e) {
    return {
      error: e instanceof Error ? e.message : "Ters kayıt oluşturulamadı.",
    };
  }

  revalidatePath("/stok");
  revalidatePath("/urunler");
  revalidatePath("/dashboard");
  revalidatePath("/raporlar");
  revalidateTag("products");
  revalidateTag("stock-tracking");
  return { success: "Ters kayıt oluşturuldu." };
}
