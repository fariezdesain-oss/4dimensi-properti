"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  MinusCircle,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { RevealCard } from "@/components/motion";
import { UnitFormModal, type UnitItem } from "@/components/perumahan/UnitFormModal";
import { AccessibleModal } from "@/components/ui/AccessibleModal";
import { formatBuildingStatus, formatRupiah } from "@/lib/format";
import { OFFLINE_MUTATION_MESSAGE, useOnlineStatus } from "@/lib/use-online-status";

export interface ProjectUnitsPanelProps {
  projectId: string;
  projectName: string;
  units: UnitItem[];
  onUnitsChanged: (
    nextUnits: UnitItem[],
    meta?: { projectStatus?: "active" | "sold_out"; message?: string }
  ) => void;
  title?: string;
  subtitle?: string;
}

export function formatUnitLabel(
  unit: Pick<UnitItem, "blockName" | "typeName">
): string {
  return unit.blockName
    ? `${unit.blockName} · Tipe ${unit.typeName}`
    : `Tipe ${unit.typeName}`;
}

export function ProjectUnitsPanel({
  projectId,
  projectName,
  units,
  onUnitsChanged,
  title = "Daftar Unit Perum",
  subtitle,
}: ProjectUnitsPanelProps) {
  const isOnline = useOnlineStatus();

  const [mutating, setMutating] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [addOpen, setAddOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<UnitItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UnitItem | null>(null);
  const [soldTarget, setSoldTarget] = useState<UnitItem | null>(null);
  const [undoTarget, setUndoTarget] = useState<UnitItem | null>(null);

  const totalAvailable = units.reduce((sum, u) => sum + u.unitsAvailable, 0);
  const totalUnits = units.reduce((sum, u) => sum + u.unitsTotal, 0);

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setActionError(null);
    setSuccessMsg(null);

    if (!isOnline) {
      setActionError(OFFLINE_MUTATION_MESSAGE);
      setDeleteTarget(null);
      return;
    }

    setMutating(true);
    try {
      const res = await fetch(`/api/units/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as {
        ok?: boolean;
        projectStatus?: "active" | "sold_out";
        error?: string;
      };
      if (!res.ok) {
        setActionError(data.error ?? "Gagal menghapus unit perum.");
        setDeleteTarget(null);
        return;
      }

      const nextUnits = units.filter((item) => item.id !== deleteTarget.id);
      const msg = `Unit ${formatUnitLabel(deleteTarget)} berhasil dihapus.`;
      setSuccessMsg(msg);
      setDeleteTarget(null);
      onUnitsChanged(nextUnits, {
        projectStatus: data.projectStatus,
        message: msg,
      });
    } catch {
      setActionError(
        "Koneksi terputus saat menghapus unit. Periksa jaringan lalu coba lagi."
      );
    } finally {
      setMutating(false);
    }
  }

  async function handleConfirmSold() {
    if (!soldTarget) return;
    setActionError(null);
    setSuccessMsg(null);

    if (!isOnline) {
      setActionError(OFFLINE_MUTATION_MESSAGE);
      setSoldTarget(null);
      return;
    }

    if (soldTarget.unitsAvailable <= 0) {
      setActionError("Stok unit ini sudah habis (0 unit tersisa).");
      setSoldTarget(null);
      return;
    }

    setMutating(true);
    try {
      const res = await fetch(`/api/units/${soldTarget.id}/sold`, {
        method: "POST",
      });
      const data = (await res.json()) as {
        unit?: UnitItem;
        projectStatus?: "active" | "sold_out";
        error?: string;
      };
      if (!res.ok || !data.unit) {
        setActionError(
          data.error ??
            "Gagal menandai unit terjual. Periksa sinyal lalu ketuk ulang."
        );
        setSoldTarget(null);
        return;
      }

      const updatedUnit: UnitItem = {
        ...data.unit,
        photoUrl: soldTarget.photoUrl ?? data.unit.photoUrl ?? null,
      };
      const nextUnits = units.map((item) =>
        item.id === soldTarget.id ? updatedUnit : item
      );
      const msg = `1 unit ${formatUnitLabel(updatedUnit)} ditandai terjual (sisa ${updatedUnit.unitsAvailable} unit).${
        data.projectStatus === "sold_out"
          ? " Seluruh stok habis: status perumahan otomatis Habis Terjual."
          : ""
      }`;
      setSuccessMsg(msg);
      setSoldTarget(null);
      onUnitsChanged(nextUnits, {
        projectStatus: data.projectStatus,
        message: msg,
      });
    } catch {
      setActionError(
        "Perubahan stok wajib dilakukan saat online. Periksa sinyal lalu coba ketuk lagi."
      );
    } finally {
      setMutating(false);
    }
  }

  async function handleConfirmUndoSold() {
    if (!undoTarget) return;
    setActionError(null);
    setSuccessMsg(null);

    if (!isOnline) {
      setActionError(OFFLINE_MUTATION_MESSAGE);
      setUndoTarget(null);
      return;
    }

    if (undoTarget.unitsAvailable >= undoTarget.unitsTotal) {
      setActionError(
        "Stok tersedia sudah sama dengan jumlah total unit sehingga tidak dapat dibatalkan."
      );
      setUndoTarget(null);
      return;
    }

    setMutating(true);
    try {
      const res = await fetch(`/api/units/${undoTarget.id}/undo-sold`, {
        method: "POST",
      });
      const data = (await res.json()) as {
        unit?: UnitItem;
        projectStatus?: "active" | "sold_out";
        error?: string;
      };
      if (!res.ok || !data.unit) {
        setActionError(
          data.error ?? "Gagal membatalkan status terjual unit."
        );
        setUndoTarget(null);
        return;
      }

      const updatedUnit: UnitItem = {
        ...data.unit,
        photoUrl: undoTarget.photoUrl ?? data.unit.photoUrl ?? null,
      };
      const nextUnits = units.map((item) =>
        item.id === undoTarget.id ? updatedUnit : item
      );
      const msg = `Koreksi Batalkan Terjual diterapkan pada ${formatUnitLabel(updatedUnit)}. Stok kembali menjadi ${updatedUnit.unitsAvailable} unit.`;
      setSuccessMsg(msg);
      setUndoTarget(null);
      onUnitsChanged(nextUnits, {
        projectStatus: data.projectStatus,
        message: msg,
      });
    } catch {
      setActionError(
        "Perubahan stok wajib dilakukan saat online. Periksa sinyal lalu coba ketuk lagi."
      );
    } finally {
      setMutating(false);
    }
  }

  return (
    <div className="bento-grid">
      <div className="bento-span-12">
        <RevealCard className="bento-tile" spotlight>
          <div className="bento-tile-head">
            <div>
              <h2 className="bento-tile-title">{title}</h2>
              <p className="bento-muted">
                {subtitle ??
                  `${units.length} kelompok unit (${totalAvailable} tersedia dari ${totalUnits} unit) di ${projectName}`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setActionError(null);
                setAddOpen(true);
              }}
              className="vk-btn vk-btn--primary vk-btn--lg"
            >
              <Plus aria-hidden="true" />
              <span>Tambah Unit</span>
            </button>
          </div>

          {successMsg ? (
            <div
              className="bento-banner bento-banner--ok"
              data-state="success"
              role="status"
            >
              <CheckCircle2 aria-hidden="true" style={{ flexShrink: 0 }} />
              <span>{successMsg}</span>
            </div>
          ) : null}

          {actionError ? (
            <div
              className="bento-banner bento-banner--err"
              data-state="error"
              role="alert"
            >
              <AlertTriangle aria-hidden="true" style={{ flexShrink: 0 }} />
              <span>{actionError}</span>
            </div>
          ) : null}

          {units.length === 0 ? (
            <div className="bento-state" data-state="empty">
              <p className="bento-muted">
                Belum ada unit perum yang dicatat untuk perumahan ini.
                Tambahkan blok atau tipe unit agar stok dan harga bisa dibagikan
                ke tim dan agent AI.
              </p>
              <div>
                <button
                  type="button"
                  onClick={() => setAddOpen(true)}
                  className="vk-btn vk-btn--primary vk-btn--lg"
                >
                  <Plus aria-hidden="true" />
                  <span>Tambah Unit Pertama</span>
                </button>
              </div>
            </div>
          ) : null}
        </RevealCard>
      </div>

      {units.map((unit) => {
        const isOut = unit.unitsAvailable <= 0;
        const isLow = unit.unitsAvailable > 0 && unit.unitsAvailable <= 3;

        return (
          <div key={unit.id} className="bento-span-6">
            <RevealCard
              className={`bento-tile bento-tile--flush vk-card ${
                isLow ? "bento-tile--warm" : ""
              }`}
            >
              {unit.photoUrl ? (
                <div className="bento-media" style={{ aspectRatio: "4 / 3" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={unit.photoUrl}
                    alt={`Foto ${formatUnitLabel(unit)}`}
                    width={480}
                    height={360}
                  />
                </div>
              ) : null}

              <div className="bento-pad">
                <div className="bento-tile-head">
                  <div>
                    <h3 className="bento-tile-title">
                      {formatUnitLabel(unit)}
                    </h3>
                    <p className="bento-muted">
                      {formatBuildingStatus(unit.buildingStatus)} · Harga{" "}
                      <span className="bento-num">
                        {formatRupiah(unit.price)}
                      </span>
                    </p>
                    {unit.notes ? (
                      <p className="bento-hint" style={{ margin: "4px 0 0" }}>
                        {unit.notes}
                      </p>
                    ) : null}
                  </div>
                  <span
                    className={`bento-badge ${
                      isOut
                        ? "bento-badge--danger"
                        : isLow
                          ? "bento-badge--warn"
                          : "bento-badge--ok"
                    }`}
                  >
                    {isOut
                      ? `Habis (0 / ${unit.unitsTotal})`
                      : isLow
                        ? `Stok Menipis: ${unit.unitsAvailable} / ${unit.unitsTotal}`
                        : `Sisa ${unit.unitsAvailable} / ${unit.unitsTotal}`}
                  </span>
                </div>

                <div className="mt-auto flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={isOut || mutating}
                    onClick={() => setSoldTarget(unit)}
                    className={`vk-btn vk-btn--lg ${
                      isLow ? "vk-btn--accent" : "vk-btn--primary"
                    }`}
                  >
                    <MinusCircle aria-hidden="true" />
                    <span>Terjual 1 Unit</span>
                  </button>
                  <button
                    type="button"
                    disabled={unit.unitsAvailable >= unit.unitsTotal || mutating}
                    onClick={() => setUndoTarget(unit)}
                    className="vk-btn vk-btn--lg"
                  >
                    <RotateCcw aria-hidden="true" />
                    <span>Batalkan Terjual</span>
                  </button>
                  <button
                    type="button"
                    disabled={mutating}
                    onClick={() => setEditTarget(unit)}
                    className="vk-btn vk-btn--lg"
                  >
                    <Edit3 aria-hidden="true" />
                    <span>Ubah</span>
                  </button>
                  <button
                    type="button"
                    disabled={mutating}
                    onClick={() => setDeleteTarget(unit)}
                    className="vk-btn vk-btn--ghost vk-btn--lg"
                    style={{ color: "var(--vk-color-danger)" }}
                  >
                    <Trash2 aria-hidden="true" />
                    <span>Hapus</span>
                  </button>
                </div>
              </div>
            </RevealCard>
          </div>
        );
      })}

      <UnitFormModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        mode="create"
        projectId={projectId}
        onSaved={({ unit, projectStatus }) => {
          const nextUnits = [...units, unit];
          const msg = `Unit ${formatUnitLabel(unit)} berhasil ditambahkan.`;
          setSuccessMsg(msg);
          onUnitsChanged(nextUnits, { projectStatus, message: msg });
        }}
      />

      <UnitFormModal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        mode="edit"
        projectId={projectId}
        initialUnit={editTarget}
        onSaved={({ unit, projectStatus }) => {
          const nextUnits = units.map((item) =>
            item.id === unit.id ? unit : item
          );
          const msg = `Perubahan unit ${formatUnitLabel(unit)} disimpan.`;
          setSuccessMsg(msg);
          onUnitsChanged(nextUnits, { projectStatus, message: msg });
        }}
      />

      <AccessibleModal
        open={Boolean(soldTarget)}
        onClose={() => !mutating && setSoldTarget(null)}
        title="Konfirmasi Unit Terjual?"
      >
        <p className="bento-muted">
          Stok{" "}
          <strong>{soldTarget ? formatUnitLabel(soldTarget) : ""}</strong> pada{" "}
          <strong>{projectName}</strong> akan berkurang{" "}
          <strong>1 unit</strong> (dari {soldTarget?.unitsAvailable ?? 0} menjadi{" "}
          {Math.max(0, (soldTarget?.unitsAvailable ?? 1) - 1)}). Nama Anda dan
          waktu konfirmasi dicatat di riwayat.
        </p>
        <div className="vk-modal-actions" style={{ flexWrap: "wrap" }}>
          <button
            type="button"
            className="vk-btn vk-btn--lg"
            disabled={mutating}
            onClick={() => setSoldTarget(null)}
          >
            Batal
          </button>
          <button
            type="button"
            className="vk-btn vk-btn--primary vk-btn--lg"
            disabled={mutating}
            onClick={handleConfirmSold}
          >
            {mutating ? "Menyimpan..." : "Ya, Tandai Terjual"}
          </button>
        </div>
      </AccessibleModal>

      <AccessibleModal
        open={Boolean(undoTarget)}
        onClose={() => !mutating && setUndoTarget(null)}
        title="Batalkan Status Terjual?"
      >
        <p className="bento-muted">
          Stok{" "}
          <strong>{undoTarget ? formatUnitLabel(undoTarget) : ""}</strong> akan
          dikembalikan <strong>+1 unit</strong> (dari{" "}
          {undoTarget?.unitsAvailable ?? 0} menjadi{" "}
          {(undoTarget?.unitsAvailable ?? 0) + 1}).
        </p>
        <div className="vk-modal-actions" style={{ flexWrap: "wrap" }}>
          <button
            type="button"
            className="vk-btn vk-btn--lg"
            disabled={mutating}
            onClick={() => setUndoTarget(null)}
          >
            Batal
          </button>
          <button
            type="button"
            className="vk-btn vk-btn--primary vk-btn--lg"
            disabled={mutating}
            onClick={handleConfirmUndoSold}
          >
            {mutating ? "Menyimpan..." : "Ya, Kembalikan 1 Stok"}
          </button>
        </div>
      </AccessibleModal>

      <AccessibleModal
        open={Boolean(deleteTarget)}
        onClose={() => !mutating && setDeleteTarget(null)}
        title="Hapus Kelompok Unit?"
      >
        <p className="bento-muted">
          Kelompok unit{" "}
          <strong>{deleteTarget ? formatUnitLabel(deleteTarget) : ""}</strong>{" "}
          beserta foto unitnya akan dihapus permanen dari{" "}
          <strong>{projectName}</strong>.
        </p>
        <div className="vk-modal-actions" style={{ flexWrap: "wrap" }}>
          <button
            type="button"
            className="vk-btn vk-btn--lg"
            disabled={mutating}
            onClick={() => setDeleteTarget(null)}
          >
            Batal
          </button>
          <button
            type="button"
            className="vk-btn vk-btn--danger vk-btn--lg"
            disabled={mutating}
            onClick={handleConfirmDelete}
          >
            {mutating ? "Menghapus..." : "Hapus Unit"}
          </button>
        </div>
      </AccessibleModal>
    </div>
  );
}
