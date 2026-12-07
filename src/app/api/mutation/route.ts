import { NextResponse } from "next/server";
import {
  placeOrderAction,
  saveOrderCorrectionsAction,
  updateOrderMovedAtAction,
} from "@/app/actions/orders";
import {
  deleteStockTrackingAction,
  retagMisplacedCustomSizeStockAction,
  saveCustomSizeStockAction,
  saveStockTrackingAction,
  setStockTrackingQtyAction,
} from "@/app/actions/stock-tracking";
import {
  deleteReturnTrackingAction,
  saveReturnTrackingAction,
  toggleReturnFlagsAction,
} from "@/app/actions/returns";
import {
  deleteFaultyProductAction,
  saveFaultyProductAction,
  toggleFaultyCompletedAction,
} from "@/app/actions/faulty-products";
import {
  createStockMovementAction,
  reverseStockMovementAction,
} from "@/app/actions/stock";
import {
  createProductAction,
  deleteProductAction,
  setProductActiveAction,
  updateProductAction,
  updateQualityUnitPriceAction,
} from "@/app/actions/products";
import {
  createSupplierAction,
  deleteSupplierAction,
  setSupplierActiveAction,
  updateSupplierAction,
} from "@/app/actions/suppliers";
import {
  adminSetUserPasswordAction,
  deleteUserAction,
  inviteUserAction,
  setUserActiveAction,
  setUserRoleAction,
  setUserStatusAction,
} from "@/app/actions/users";
import { changeOwnPasswordAction } from "@/app/actions/auth";
import {
  createSupplierPaymentAction,
  deleteSupplierPaymentAction,
} from "@/app/actions/payments";
import {
  commitProductImportAction,
  previewProductImportMetaAction,
} from "@/app/actions/import-products";

type Result = {
  error?: string;
  success?: string;
  inserted?: number;
  skippedExisting?: number;
  retagged?: number;
  id?: string;
  preview?: unknown;
};
type Handler = (args: unknown) => Promise<Result>;

function obj(args: unknown): Record<string, unknown> {
  return args && typeof args === "object"
    ? (args as Record<string, unknown>)
    : {};
}

function toFormData(args: unknown) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(obj(args))) {
    if (v == null) continue;
    fd.set(k, String(v));
  }
  return fd;
}

const handlers: Record<string, Handler> = {
  placeOrder: (args) => placeOrderAction(obj(args) as never),
  saveOrderCorrections: (args) =>
    saveOrderCorrectionsAction(obj(args) as never),
  updateOrderMovedAt: (args) =>
    updateOrderMovedAtAction(obj(args) as never),
  setStockQty: (args) => {
    const a = obj(args);
    return setStockTrackingQtyAction({
      id: String(a.id ?? ""),
      quantity: Number(a.quantity),
    });
  },
  saveStockTracking: (args) => saveStockTrackingAction(obj(args) as never),
  saveCustomSizeStock: (args) =>
    saveCustomSizeStockAction(obj(args) as never),
  retagCustomSizeStock: () => retagMisplacedCustomSizeStockAction(),
  deleteStockTracking: (args) =>
    deleteStockTrackingAction(String(obj(args).id ?? "")),
  saveReturn: (args) => saveReturnTrackingAction(obj(args) as never),
  toggleReturn: (args) => toggleReturnFlagsAction(obj(args) as never),
  deleteReturn: (args) =>
    deleteReturnTrackingAction(String(obj(args).id ?? "")),
  saveFaultyProduct: (args) => saveFaultyProductAction(obj(args) as never),
  toggleFaultyCompleted: (args) => {
    const a = obj(args);
    return toggleFaultyCompletedAction({
      id: String(a.id ?? ""),
      completed: Boolean(a.completed),
    });
  },
  deleteFaultyProduct: (args) =>
    deleteFaultyProductAction(String(obj(args).id ?? "")),
  reverseStockMovement: (args) =>
    reverseStockMovementAction(String(obj(args).id ?? "")),
  createStockMovement: (args) => createStockMovementAction({}, toFormData(args)),
  setProductActive: (args) => {
    const a = obj(args);
    return setProductActiveAction(String(a.id ?? ""), Boolean(a.active));
  },
  deleteProduct: (args) =>
    deleteProductAction(String(obj(args).id ?? "")),
  createProduct: (args) => createProductAction({}, toFormData(args)),
  updateProduct: (args) => updateProductAction({}, toFormData(args)),
  updateQualityPrice: (args) =>
    updateQualityUnitPriceAction({}, toFormData(args)),
  createSupplier: (args) => createSupplierAction({}, toFormData(args)),
  updateSupplier: (args) => updateSupplierAction({}, toFormData(args)),
  setSupplierActive: (args) => {
    const a = obj(args);
    return setSupplierActiveAction(String(a.id ?? ""), Boolean(a.active));
  },
  deleteSupplier: (args) =>
    deleteSupplierAction(String(obj(args).id ?? "")),
  inviteUser: (args) => inviteUserAction({}, toFormData(args)),
  changeOwnPassword: (args) => changeOwnPasswordAction({}, toFormData(args)),
  adminSetUserPassword: (args) =>
    adminSetUserPasswordAction({}, toFormData(args)),
  setUserStatus: (args) => {
    const a = obj(args);
    return setUserStatusAction(
      String(a.id ?? ""),
      a.status as "approved" | "rejected" | "pending",
    );
  },
  setUserRole: (args) => {
    const a = obj(args);
    return setUserRoleAction(String(a.id ?? ""), a.role as "admin" | "user");
  },
  setUserActive: (args) => {
    const a = obj(args);
    return setUserActiveAction(String(a.id ?? ""), Boolean(a.active));
  },
  deleteUser: (args) => deleteUserAction(String(obj(args).id ?? "")),
  previewImport: (args) =>
    previewProductImportMetaAction(String(obj(args).rowsJson ?? "[]")),
  commitImport: (args) => {
    const a = obj(args);
    return commitProductImportAction(
      String(a.rowsJson ?? "[]"),
      String(a.confirmation ?? ""),
    );
  },
  createSupplierPayment: (args) =>
    createSupplierPaymentAction({}, toFormData(args)),
  deleteSupplierPayment: (args) =>
    deleteSupplierPaymentAction(String(obj(args).id ?? "")),
};

export async function POST(request: Request) {
  try {
    const site = request.headers.get("sec-fetch-site");
    if (site === "cross-site") {
      return NextResponse.json(
        { error: "Geçersiz istek kaynağı." },
        { status: 403 },
      );
    }

    const body = await request.json();
    const name = String(body?.name ?? "");
    const handler = handlers[name];
    if (!handler) {
      return NextResponse.json({ error: "Bilinmeyen işlem." }, { status: 400 });
    }

    const result = await handler(body?.args);
    if (result?.error) {
      return NextResponse.json(result, { status: 400 });
    }
    return NextResponse.json(result ?? { success: "Tamam" });
  } catch (e) {
    return NextResponse.json(
      {
        error:
          e instanceof Error ? e.message : "İşlem sırasında beklenmeyen hata.",
      },
      { status: 500 },
    );
  }
}
