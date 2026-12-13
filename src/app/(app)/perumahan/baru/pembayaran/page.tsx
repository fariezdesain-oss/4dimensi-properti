"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { CheckCircle2, CreditCard, Save } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { RevealCard, RevealSection } from "@/components/motion";
import {
  useWizardDraft,
  type WizardPaymentDraft,
} from "@/components/wizard/WizardContext";
import { formatHousingType } from "@/lib/format";
import { OFFLINE_MUTATION_MESSAGE, useOnlineStatus } from "@/lib/use-online-status";
import { paymentOptionSchema } from "@/lib/validators";

const METHOD_META: Record<
  WizardPaymentDraft["method"],
  { title: string; badgeText: string; badgeClass: string; hasTenor: boolean }
> = {
  kpr: {
    title: "KPR (Bank / FLPP)",
    badgeText: "Dipilih",
    badgeClass: "bento-badge--subsidi",
    hasTenor: true,
  },
  cash: {
    title: "Cash Keras",
    badgeText: "Dipilih",
    badgeClass: "bento-badge--ok",
    hasTenor: false,
  },
  tempo: {
    title: "Cash Bertahap (Tempo Developer)",
    badgeText: "Dipilih",
    badgeClass: "bento-badge--warn",
    hasTenor: true,
  },
};

export default function PerumahanBaruLangkah3Page() {
  const router = useRouter();
  const isOnline = useOnlineStatus();
  const { draft, hydrated, setPayments, resetDraft } = useWizardDraft();
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const enabledPayments = draft.payments.filter((item) => item.enabled);
  const sharedScope =
    draft.payments[0]?.unitIndex === null || draft.payments[0]?.unitIndex === undefined
      ? ""
      : String(draft.payments[0].unitIndex);

  const totalUnitsAvailable = draft.units.reduce(
    (sum, item) => sum + item.unitsAvailable,
    0
  );

  function updatePaymentField(
    localId: string,
    patch: Partial<WizardPaymentDraft>
  ) {
    setErrorMsg(null);
    setSuccessMsg(null);
    setPayments(
      draft.payments.map((item) =>
        item.localId === localId ? { ...item, ...patch } : item
      )
    );
  }

  function handleScopeAllChange(value: string) {
    const unitIndex = value === "" ? null : Number(value);
    setErrorMsg(null);
    setSuccessMsg(null);
    setPayments(
      draft.payments.map((item) => ({
        ...item,
        unitIndex: Number.isInteger(unitIndex) ? unitIndex : null,
      }))
    );
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!isOnline) {
      setErrorMsg(OFFLINE_MUTATION_MESSAGE);
      return;
    }

    if (!draft.name.trim() || !draft.developerId.trim() || !draft.area.trim()) {
      setErrorMsg(
        "Data dasar perumahan pada Langkah 1 belum lengkap. Kembali ke Langkah 1 tanpa menghapus pilihan pembayaran."
      );
      return;
    }

    if (draft.units.length === 0) {
      setErrorMsg(
        "Daftar unit pada Langkah 2 masih kosong. Tambahkan minimal satu tipe unit."
      );
      return;
    }

    if (enabledPayments.length === 0) {
      setErrorMsg("Pilih minimal satu metode pembayaran (KPR, Cash, atau Tempo).");
      return;
    }

    const validatedPayments: Array<{
      unitIndex: number | null;
      method: WizardPaymentDraft["method"];
      downPayment: number | null;
      tenorMonths: number | null;
      installmentEstimate: number | null;
      notes: string | null;
    }> = [];

    for (const payment of enabledPayments) {
      const parsed = paymentOptionSchema.safeParse({
        unitListingId: null,
        unitIndex: payment.unitIndex,
        method: payment.method,
        downPayment:
          payment.downPayment.trim() === "" ? null : payment.downPayment,
        tenorMonths:
          payment.tenorMonths.trim() === "" ? null : payment.tenorMonths,
        installmentEstimate:
          payment.installmentEstimate.trim() === ""
            ? null
            : payment.installmentEstimate,
        notes: payment.notes.trim() || null,
      });

      if (!parsed.success) {
        setErrorMsg(
          parsed.error.issues[0]?.message ??
            `Periksa kembali isian untuk metode ${METHOD_META[payment.method].title}.`
        );
        return;
      }

      validatedPayments.push({
        unitIndex: parsed.data.unitIndex ?? null,
        method: parsed.data.method,
        downPayment: parsed.data.downPayment ?? null,
        tenorMonths: parsed.data.tenorMonths ?? null,
        installmentEstimate: parsed.data.installmentEstimate ?? null,
        notes: parsed.data.notes ?? null,
      });
    }

    setSubmitting(true);
    try {
      const hasUploadedCover =
        draft.coverPhoto &&
        !draft.coverPhoto.cloudinaryPublicId.startsWith("draft-");

      const res = await fetch("/api/projects/wizard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          project: {
            name: draft.name,
            developerId: draft.developerId,
            area: draft.area,
            address: draft.address || null,
            mapsUrl: draft.mapsUrl || null,
            housingType: draft.housingType,
            description: draft.description || null,
          },
          units: draft.units.map((u) => ({
            blockName: u.blockName || null,
            typeName: u.typeName,
            buildingStatus: u.buildingStatus,
            unitsTotal: u.unitsTotal,
            unitsAvailable: u.unitsAvailable,
            price: u.price ? Number(u.price) : null,
            notes: u.notes || null,
            photo:
              u.photo && !u.photo.cloudinaryPublicId.startsWith("draft-")
                ? {
                    cloudinaryPublicId: u.photo.cloudinaryPublicId,
                    url: u.photo.url,
                    width: u.photo.width ?? null,
                    height: u.photo.height ?? null,
                  }
                : null,
          })),
          payments: validatedPayments,
          coverPhoto: hasUploadedCover ? draft.coverPhoto : null,
        }),
      });

      const data = (await res.json()) as {
        project?: { id: string };
        error?: string;
      };

      if (!res.ok || !data.project) {
        setErrorMsg(
          data.error ??
            "Gagal menyimpan perumahan. Data formulir tetap utuh, silakan coba simpan ulang."
        );
        return;
      }

      setSuccessMsg(
        "Perumahan berhasil disimpan dan siap dibaca tim serta jalur MCP. Mengalihkan ke halaman detail..."
      );
      resetDraft();
      router.push(`/perumahan/${data.project.id}`);
      router.refresh();
    } catch {
      setErrorMsg(
        "Gagal menyimpan karena sinyal terputus. Data formulir tetap utuh, silakan coba simpan ulang."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell
      title="Tambah Perumahan: Pembayaran"
      subtitle="Langkah 3 dari 3 · Pilih metode pembayaran KPR, Cash, atau Tempo lalu simpan"
      backHref="/perumahan/baru/unit"
      backLabel="Kembali ke Langkah 2 Daftar Unit"
      hideMobileNav
    >
      <form onSubmit={handleSubmit} className="bento-grid" noValidate>
        <div className="bento-span-12">
          <ol className="bento-stepper" aria-label="Tahapan tambah perumahan">
            <li className="bento-step" data-done="">
              <span className="bento-step-num">01</span>
              <span>Data Dasar</span>
            </li>
            <li className="bento-step" data-done="">
              <span className="bento-step-num">02</span>
              <span>Daftar Unit</span>
            </li>
            <li className="bento-step" aria-current="step">
              <span className="bento-step-num">03</span>
              <span>Pembayaran</span>
            </li>
          </ol>
        </div>

        <RevealSection className="bento-span-7">
          <RevealCard className="bento-tile">
            <div className="bento-tile-head">
              <div>
                <h2 className="bento-tile-title">Pilih Metode Pembayaran</h2>
                <p className="bento-muted">
                  Bisa memilih lebih dari satu metode. Berlaku untuk seluruh
                  perumahan atau unit tertentu.
                </p>
              </div>
              <CreditCard aria-hidden="true" color="var(--vk-color-primary)" />
            </div>

            <div className="bento-field">
              <label className="bento-label" htmlFor="pay-scope">
                Berlaku Untuk
              </label>
              <select
                className="bento-select"
                id="pay-scope"
                name="unit_listing_scope"
                value={sharedScope}
                onChange={(e) => handleScopeAllChange(e.target.value)}
              >
                <option value="">Seluruh perumahan</option>
                {draft.units.map((unit, idx) => (
                  <option key={unit.localId} value={String(idx)}>
                    {unit.blockName
                      ? `${unit.blockName} · Tipe ${unit.typeName}`
                      : `Tipe ${unit.typeName}`}
                  </option>
                ))}
              </select>
            </div>

            {draft.payments.map((payment) => {
              const meta = METHOD_META[payment.method];
              return (
                <div
                  key={payment.localId}
                  style={{
                    borderTop: "1px solid var(--vk-color-border)",
                    paddingTop: 14,
                    display: "flex",
                    flexDirection: "column",
                    gap: 12,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 12,
                      minHeight: 48,
                    }}
                  >
                    <label
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 12,
                        fontWeight: 700,
                        cursor: "pointer",
                        minHeight: 48,
                        flex: 1,
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={payment.enabled}
                        onChange={(e) =>
                          updatePaymentField(payment.localId, {
                            enabled: e.target.checked,
                          })
                        }
                        style={{ width: 22, height: 22 }}
                      />
                      <span>{meta.title}</span>
                    </label>
                    <span
                      className={`bento-badge ${
                        payment.enabled ? meta.badgeClass : ""
                      }`}
                    >
                      {payment.enabled ? meta.badgeText : "Opsional"}
                    </span>
                  </div>

                  {payment.enabled ? (
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns:
                          "repeat(auto-fit,minmax(150px,1fr))",
                        gap: 12,
                      }}
                    >
                      <div className="bento-field">
                        <label
                          className="bento-label"
                          htmlFor={`${payment.localId}-dp`}
                        >
                          DP (Rp, Opsional)
                        </label>
                        <input
                          className="bento-input bento-num"
                          id={`${payment.localId}-dp`}
                          type="number"
                          min={0}
                          step={100000}
                          placeholder="2000000"
                          value={payment.downPayment}
                          onChange={(e) =>
                            updatePaymentField(payment.localId, {
                              downPayment: e.target.value,
                            })
                          }
                        />
                      </div>

                      {meta.hasTenor ? (
                        <div className="bento-field">
                          <label
                            className="bento-label"
                            htmlFor={`${payment.localId}-tenor`}
                          >
                            Tenor (Bulan)
                          </label>
                          <input
                            className="bento-input bento-num"
                            id={`${payment.localId}-tenor`}
                            type="number"
                            min={1}
                            max={480}
                            placeholder={payment.method === "kpr" ? "240" : "12"}
                            value={payment.tenorMonths}
                            onChange={(e) =>
                              updatePaymentField(payment.localId, {
                                tenorMonths: e.target.value,
                              })
                            }
                          />
                        </div>
                      ) : null}

                      {meta.hasTenor ? (
                        <div className="bento-field">
                          <label
                            className="bento-label"
                            htmlFor={`${payment.localId}-cicilan`}
                          >
                            Estimasi Cicilan/Bln
                          </label>
                          <input
                            className="bento-input bento-num"
                            id={`${payment.localId}-cicilan`}
                            type="number"
                            min={0}
                            step={50000}
                            placeholder="1180000"
                            value={payment.installmentEstimate}
                            onChange={(e) =>
                              updatePaymentField(payment.localId, {
                                installmentEstimate: e.target.value,
                              })
                            }
                          />
                        </div>
                      ) : null}

                      <div
                        className="bento-field"
                        style={{ gridColumn: "1 / -1" }}
                      >
                        <label
                          className="bento-label"
                          htmlFor={`${payment.localId}-notes`}
                        >
                          Catatan {meta.title} (Opsional)
                        </label>
                        <input
                          className="bento-input"
                          id={`${payment.localId}-notes`}
                          type="text"
                          placeholder="Contoh: Bebas biaya BPHTB dan akad untuk booking bulan ini."
                          value={payment.notes}
                          onChange={(e) =>
                            updatePaymentField(payment.localId, {
                              notes: e.target.value,
                            })
                          }
                        />
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </RevealCard>
        </RevealSection>

        <RevealSection className="bento-span-5">
          <RevealCard className="bento-tile bento-tile--ink">
            <div className="bento-tile-head">
              <span className="bento-badge bento-badge--ink">
                Ringkasan Sebelum Simpan
              </span>
            </div>

            <h2
              className="bento-tile-title"
              style={{ color: "#FFFFFF", fontSize: 20 }}
            >
              {draft.name.trim() || "Nama Perumahan Belum Diisi"}
            </h2>
            <p className="bento-muted">
              {draft.developerName.trim() || "Developer belum dipilih"} ·{" "}
              {draft.area.trim() || "Daerah belum diisi"} ·{" "}
              {formatHousingType(draft.housingType)}
            </p>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 10,
                marginTop: 4,
              }}
            >
              <div
                style={{
                  padding: 12,
                  borderRadius: 14,
                  background: "rgba(255,255,255,0.12)",
                }}
              >
                <div style={{ fontSize: 12, color: "#DBEAFE" }}>
                  Kelompok Unit
                </div>
                <div
                  className="bento-num"
                  style={{ fontSize: 18, fontWeight: 800, color: "#FFFFFF" }}
                >
                  {draft.units.length} tipe
                </div>
              </div>
              <div
                style={{
                  padding: 12,
                  borderRadius: 14,
                  background: "rgba(255,255,255,0.12)",
                }}
              >
                <div style={{ fontSize: 12, color: "#DBEAFE" }}>
                  Total Tersedia
                </div>
                <div
                  className="bento-num"
                  style={{ fontSize: 18, fontWeight: 800, color: "#FFFFFF" }}
                >
                  {totalUnitsAvailable} unit
                </div>
              </div>
            </div>

            <div
              style={{
                padding: 12,
                borderRadius: 14,
                background: "rgba(255,255,255,0.10)",
              }}
            >
              <div style={{ fontSize: 12, color: "#DBEAFE", marginBottom: 4 }}>
                Metode Pembayaran Aktif
              </div>
              <div style={{ fontSize: 14, fontWeight: 700, color: "#FFFFFF" }}>
                {enabledPayments.length > 0
                  ? enabledPayments
                      .map((p) => METHOD_META[p.method].title)
                      .join(", ")
                  : "Belum ada metode dipilih"}
              </div>
            </div>

            <p className="bento-muted" style={{ fontSize: 13 }}>
              Setelah disimpan ke server, data langsung tampil di katalog tim
              sales dan dapat dibaca seluruh jalur MCP agent AI.
            </p>

            {!hydrated || submitting ? (
              <div
                className="bento-banner bento-banner--info"
                data-state="loading"
                role="status"
              >
                <span>
                  Menyimpan perumahan, unit, dan metode pembayaran...
                </span>
              </div>
            ) : null}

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

            {errorMsg ? (
              <div
                className="bento-banner bento-banner--err"
                data-state="error"
                role="alert"
              >
                <span>{errorMsg}</span>
              </div>
            ) : null}
          </RevealCard>
        </RevealSection>

        <div className="bento-actionbar">
          <Link href="/perumahan/baru/unit" className="vk-btn vk-btn--lg">
            Kembali ke Langkah 2
          </Link>
          <button
            type="submit"
            disabled={!hydrated || submitting}
            className="vk-btn vk-btn--primary vk-btn--lg"
            style={{ flex: 1 }}
          >
            <Save aria-hidden="true" />
            <span>{submitting ? "Menyimpan..." : "Simpan Perumahan"}</span>
          </button>
        </div>
      </form>
    </AppShell>
  );
}

