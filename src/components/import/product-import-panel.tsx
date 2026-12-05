"use client";

import { useState, useTransition } from "react";
import type { ImportPreviewState } from "@/app/actions/import-products";
import { parseProductWorkbook } from "@/lib/excel-import";
import { runMutation } from "@/lib/client-mutation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatMoneyTRY, formatNumberTR } from "@/lib/format";

export function ProductImportPanel() {
  const [previewState, setPreviewState] = useState<ImportPreviewState | null>(
    null,
  );
  const [confirmation, setConfirmation] = useState("");
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const preview = previewState?.preview;

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-border bg-card p-4">
        <h2 className="mb-1 text-sm font-medium">1. Excel önizleme</h2>
        <p className="mb-3 text-sm text-muted-foreground">
          Dosya önce tarayıcıda analiz edilir. Toplu aktarım yalnızca onaydan
          sonra yapılır.
        </p>
        <form
          className="flex flex-col gap-3 sm:flex-row sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const file = fd.get("file");
            setResult(null);
            setError(null);
            setConfirmation("");
            if (!(file instanceof File) || file.size === 0) {
              setError("Excel dosyası seçin.");
              return;
            }
            if (file.size > 5 * 1024 * 1024) {
              setError("Dosya en fazla 5 MB olabilir.");
              return;
            }
            startTransition(async () => {
              try {
                const buffer = await file.arrayBuffer();
                const local = parseProductWorkbook(buffer);
                if (local.validRows.length === 0) {
                  setPreviewState({
                    error: "Geçerli satır yok. Kolon başlıklarını kontrol edin.",
                  });
                  setError("Geçerli satır yok. Kolon başlıklarını kontrol edin.");
                  return;
                }
                const meta = await runMutation("previewImport", {
                  rowsJson: JSON.stringify(local.validRows),
                });
                if (meta.error) {
                  setPreviewState({ error: meta.error });
                  setError(meta.error);
                  return;
                }
                if (meta.preview) {
                  setPreviewState({
                    preview: meta.preview as NonNullable<
                      ImportPreviewState["preview"]
                    >,
                  });
                } else {
                  setError("Önizleme yanıtı okunamadı.");
                }
              } catch {
                setError("Dosya okunamadı. Excel (.xlsx) seçtiğinizden emin olun.");
              }
            });
          }}
        >
          <div className="flex-1 space-y-1.5">
            <Label htmlFor="file">Ürün Excel dosyası</Label>
            <Input id="file" name="file" type="file" accept=".xlsx,.xls" required />
          </div>
          <Button type="submit" disabled={pending}>
            {pending ? "Analiz ediliyor…" : "Önizle"}
          </Button>
        </form>
      </div>

      {(error || previewState?.error) && (
        <Alert variant="destructive">
          <AlertDescription>{error || previewState?.error}</AlertDescription>
        </Alert>
      )}

      {preview && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Satır" value={String(preview.totalRows)} />
            <Stat label="Geçerli ürün" value={String(preview.validRows.length)} />
            <Stat
              label="Dosyada yinelenen"
              value={String(preview.duplicateNamesInFile.length)}
            />
            <Stat
              label="Sistemde zaten var"
              value={String(preview.existingNames)}
            />
          </div>

          {preview.unknownSuppliers.length > 0 && (
            <Alert variant="destructive">
              <AlertTitle>Bilinmeyen tedarikçi</AlertTitle>
              <AlertDescription>
                {preview.unknownSuppliers.join(", ")} — önce tedarikçi kaydı
                oluşturun.
              </AlertDescription>
            </Alert>
          )}

          <div className="rounded-xl border border-border bg-card p-4">
            <h3 className="mb-2 text-sm font-medium">Tedarikçi dağılımı</h3>
            <ul className="grid gap-1 text-sm sm:grid-cols-2">
              {Object.entries(preview.supplierCounts).map(([name, count]) => (
                <li key={name} className="flex justify-between gap-4">
                  <span>{name}</span>
                  <span className="text-muted-foreground">{count}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="overflow-x-auto rounded-xl border border-border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Stok kodu</TableHead>
                  <TableHead>Tedarikçi</TableHead>
                  <TableHead className="text-right">m²</TableHead>
                  <TableHead className="text-right">Birim</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {preview.sample.map((r) => (
                  <TableRow key={`${r.excelRow}-${r.name}`}>
                    <TableCell className="font-medium">{r.name}</TableCell>
                    <TableCell>{r.supplierName}</TableCell>
                    <TableCell className="text-right">
                      {r.areaM2 == null ? "—" : formatNumberTR(r.areaM2)}
                    </TableCell>
                    <TableCell className="text-right">
                      {r.unitPricePerM2 == null
                        ? "—"
                        : formatMoneyTRY(r.unitPricePerM2)}
                    </TableCell>
                    <TableCell className="text-right">
                      {formatMoneyTRY(r.purchasePrice)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <p className="border-t px-4 py-2 text-xs text-muted-foreground">
              Örnek ilk {preview.sample.length} satır · sayfa: {preview.sheetName}
            </p>
          </div>

          <div className="rounded-xl border border-border bg-card p-4">
            <h2 className="mb-1 text-sm font-medium">2. Aktarım onayı</h2>
            <p className="mb-3 text-sm text-muted-foreground">
              Eklenecek yaklaşık{" "}
              <strong>
                {Math.max(
                  preview.validRows.length -
                    preview.existingNames -
                    preview.validRows.filter((r) =>
                      preview.unknownSuppliers.includes(r.supplierName),
                    ).length,
                  0,
                )}
              </strong>{" "}
              ürün. Onaylamak için aşağıya <strong>AKTAR</strong> yazın.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="space-y-1.5">
                <Label htmlFor="confirm">Onay metni</Label>
                <Input
                  id="confirm"
                  value={confirmation}
                  onChange={(e) => setConfirmation(e.target.value)}
                  placeholder="AKTAR"
                  autoComplete="off"
                />
              </div>
              <Button
                disabled={
                  pending ||
                  preview.unknownSuppliers.length > 0 ||
                  confirmation.trim().toLocaleUpperCase("tr-TR") !== "AKTAR"
                }
                onClick={() => {
                  setResult(null);
                  setError(null);
                  startTransition(async () => {
                    const res = await runMutation("commitImport", {
                      rowsJson: JSON.stringify(preview.validRows),
                      confirmation,
                    });
                    if (res.error) setError(res.error);
                    else {
                      setResult(
                        [
                          res.success ?? "Aktarım tamamlandı.",
                          res.inserted != null ? `${res.inserted} eklendi` : null,
                          res.skippedExisting != null
                            ? `${res.skippedExisting} zaten vardı`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(" · "),
                      );
                      setPreviewState(null);
                      setConfirmation("");
                    }
                  });
                }}
              >
                {pending ? "Aktarılıyor…" : "Toplu aktarımı başlat"}
              </Button>
            </div>
          </div>
        </>
      )}

      {result && (
        <Alert>
          <AlertDescription>{result}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-2xl font-semibold">{value}</div>
    </div>
  );
}
