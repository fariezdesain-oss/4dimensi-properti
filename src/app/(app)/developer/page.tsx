"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Plus, Search } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { CountUpNumber, RevealCard, RevealSection } from "@/components/motion";
import { AccessibleModal } from "@/components/ui/AccessibleModal";
import { OFFLINE_MUTATION_MESSAGE, useOnlineStatus } from "@/lib/use-online-status";
import {
  emitRealtimeDataUpdate,
  useRealtimeSync,
} from "@/lib/use-realtime-sync";
import { developerSchema } from "@/lib/validators";

export interface DeveloperItem {
  id: string;
  name: string;
  contactName: string | null;
  phone: string | null;
  notes: string | null;
  projectCount: number;
}

export default function DeveloperPage() {
  const isOnline = useOnlineStatus();
  const [developers, setDevelopers] = useState<DeveloperItem[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<DeveloperItem | null>(null);
  const [deleting, setDeleting] = useState<DeveloperItem | null>(null);

  const [formName, setFormName] = useState("");
  const [formContact, setFormContact] = useState("");
  const [formPhone, setFormPhone] = useState("");
  const [formNotes, setFormNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const loadDevelopers = useCallback(async (options?: { silent?: boolean }) => {
    const silent = options?.silent ?? false;
    if (!silent) {
      setLoading(true);
      setErrorMsg(null);
    }
    try {
      const res = await fetch("/api/developers", { cache: "no-store" });
      const data = (await res.json()) as {
        developers?: DeveloperItem[];
        error?: string;
      };
      if (!res.ok) {
        if (!silent) {
          setErrorMsg(
            data.error ?? "Gagal memuat daftar developer dari server."
          );
        }
        return;
      }
      setDevelopers(data.developers ?? []);
    } catch {
      if (!silent) {
        setErrorMsg(
          "Tidak dapat terhubung ke server. Periksa koneksi internet Anda lalu coba muat ulang."
        );
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadDevelopers();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadDevelopers]);

  useRealtimeSync(
    () => loadDevelopers({ silent: true }),
    { intervalMs: 20_000 }
  );

  const filteredDevelopers = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return developers;
    return developers.filter(
      (dev) =>
        dev.name.toLowerCase().includes(q) ||
        (dev.contactName ?? "").toLowerCase().includes(q)
    );
  }, [developers, query]);

  function openAddModal() {
    setFormName("");
    setFormContact("");
    setFormPhone("");
    setFormNotes("");
    setFormError(null);
    setAddOpen(true);
  }

  function openEditModal(dev: DeveloperItem) {
    setFormName(dev.name);
    setFormContact(dev.contactName ?? "");
    setFormPhone(dev.phone ?? "");
    setFormNotes(dev.notes ?? "");
    setFormError(null);
    setEditing(dev);
  }

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    if (!isOnline) {
      setFormError(OFFLINE_MUTATION_MESSAGE);
      return;
    }
    const parsed = developerSchema.safeParse({
      name: formName,
      contactName: formContact,
      phone: formPhone,
      notes: formNotes,
    });
    if (!parsed.success) {
      setFormError(
        parsed.error.issues[0]?.message ?? "Periksa kembali data developer."
      );
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/developers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const data = (await res.json()) as {
        developer?: DeveloperItem;
        error?: string;
      };
      if (!res.ok || !data.developer) {
        setFormError(data.error ?? "Gagal menyimpan developer baru.");
        return;
      }

      setAddOpen(false);
      setStatusMsg(
        "Data developer tersimpan dan langsung tersedia di dropdown form perumahan."
      );
      emitRealtimeDataUpdate();
      await loadDevelopers();
    } catch {
      setFormError(
        "Koneksi terputus saat menyimpan. Input Anda tetap aman, silakan coba lagi."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdate(event: FormEvent) {
    event.preventDefault();
    if (!editing) return;
    setFormError(null);
    if (!isOnline) {
      setFormError(OFFLINE_MUTATION_MESSAGE);
      return;
    }

    const parsed = developerSchema.safeParse({
      name: formName,
      contactName: formContact,
      phone: formPhone,
      notes: formNotes,
    });
    if (!parsed.success) {
      setFormError(
        parsed.error.issues[0]?.message ?? "Periksa kembali data developer."
      );
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/developers/${editing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFormError(data.error ?? "Gagal memperbarui developer.");
        return;
      }

      const updatedName = parsed.data.name;
      setEditing(null);
      setStatusMsg(`Perubahan data ${updatedName} tersimpan.`);
      emitRealtimeDataUpdate();
      await loadDevelopers();
    } catch {
      setFormError(
        "Koneksi terputus saat menyimpan perubahan. Input Anda tetap aman, silakan coba lagi."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteConfirm() {
    if (!deleting) return;
    if (!isOnline) {
      setErrorMsg(OFFLINE_MUTATION_MESSAGE);
      setDeleting(null);
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/developers/${deleting.id}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? "Gagal menghapus developer.");
        setDeleting(null);
        return;
      }

      const deletedName = deleting.name;
      setDeleting(null);
      setStatusMsg(`Developer ${deletedName} telah dihapus.`);
      emitRealtimeDataUpdate();
      await loadDevelopers();
    } catch {
      setErrorMsg(
        "Koneksi terputus saat menghapus developer. Silakan coba lagi."
      );
      setDeleting(null);
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell
      title="Daftar Developer"
      subtitle="Kelola pengembang rekanan agar cepat dipilih saat menambah perumahan baru"
      hasMobileFab
      actions={
        <button
          type="button"
          onClick={openAddModal}
          className="vk-btn hidden lg:inline-flex !border-[#633E15] !bg-[#7A4E1D] !text-white hover:!bg-[#633E15] dark:!border-[#A1682B] dark:!bg-[#8C5A23] dark:hover:!bg-[#754918]"
        >
          <Plus aria-hidden="true" />
          <span>Tambah Developer</span>
        </button>
      }
    >
      <div className="bento-grid">
        <RevealCard className="bento-tile bento-span-8 order-2 sm:order-none" spotlight>
          <div className="bento-search">
            <Search
              size={20}
              style={{ color: "var(--vk-color-muted)" }}
              aria-hidden="true"
            />
            <label htmlFor="cari-dev" className="sr-only">
              Cari nama developer atau PIC
            </label>
            <input
              id="cari-dev"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nama developer atau nama kontak PIC..."
            />
          </div>
          {statusMsg ? (
            <div
              className="bento-banner bento-banner--ok"
              data-state="success"
              role="status"
            >
              <span>{statusMsg}</span>
            </div>
          ) : null}
        </RevealCard>

        <RevealCard className="bento-tile bento-tile--ink bento-span-4 order-1 sm:order-none" spotlight>
          <span className="bento-badge bento-badge--ink">Total Rekanan</span>
          <p className="bento-kpi" style={{ color: "#FFFFFF" }}>
            <CountUpNumber value={developers.length} />
          </p>
          <p className="bento-muted">
            Kontak PIC dan catatan internal developer hanya tampil di aplikasi
            tim, tidak dibagikan ke jalur MCP pelanggan.
          </p>
        </RevealCard>
      </div>

      <RevealSection
        className="bento-grid mt-4"
        refreshKey={filteredDevelopers.length}
      >
        {loading ? (
          <section
            className="bento-tile bento-span-12"
            data-state="loading"
            role="status"
          >
            <h2 className="bento-tile-title">Memuat Daftar Developer</h2>
            <p className="bento-muted">
              Mengambil daftar pengembang rekanan dari server...
            </p>
          </section>
        ) : null}

        {errorMsg ? (
          <section
            className="bento-tile bento-tile--warm bento-span-12"
            data-state="error"
            role="alert"
          >
            <h2 className="bento-tile-title">Gagal Memproses Data</h2>
            <p className="bento-muted">{errorMsg}</p>
            <div>
              <button
                type="button"
                onClick={() => void loadDevelopers()}
                className="vk-btn"
              >
                Muat Ulang
              </button>
            </div>
          </section>
        ) : null}

        {!loading && !errorMsg && filteredDevelopers.length === 0 ? (
          <section
            className="bento-tile bento-tile--soft bento-span-12"
            data-state="empty"
          >
            <h2 className="bento-tile-title">Belum Ada Developer</h2>
            <p className="bento-muted">
              Tambahkan data developer terlebih dahulu agar mudah dipilih di
              langkah pertama wizard perumahan.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={openAddModal}
                className="vk-btn vk-btn--primary"
              >
                + Tambah Developer
              </button>
              {query ? (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="vk-btn"
                >
                  Reset Pencarian
                </button>
              ) : null}
            </div>
          </section>
        ) : null}

        {!loading &&
          filteredDevelopers.map((dev, idx) => (
            <RevealCard
              key={dev.id}
              staggerIndex={idx}
              className="bento-tile bento-span-4 vk-card"
              spotlight
            >
              <div className="bento-tile-head">
                <div>
                  <h2 className="bento-tile-title">{dev.name}</h2>
                  <p className="bento-muted">
                    {dev.contactName || dev.phone
                      ? `PIC: ${dev.contactName ?? "-"} · ${dev.phone ?? "-"}`
                      : "Belum ada kontak PIC"}
                  </p>
                </div>
                <span className="bento-badge bento-badge--subsidi">
                  {dev.projectCount} perumahan
                </span>
              </div>
              {dev.notes ? <p className="bento-muted">{dev.notes}</p> : null}
              <div className="mt-auto flex gap-2">
                <button
                  type="button"
                  onClick={() => openEditModal(dev)}
                  className="vk-btn flex-1 justify-center max-lg:!min-h-[40px] lg:flex-none"
                >
                  Ubah
                </button>
                <button
                  type="button"
                  onClick={() => setDeleting(dev)}
                  className="vk-btn vk-btn--ghost flex-1 justify-center max-lg:!min-h-[40px] lg:flex-none"
                  style={{ color: "var(--vk-color-danger)" }}
                >
                  Hapus
                </button>
              </div>
            </RevealCard>
          ))}
      </RevealSection>

      <AccessibleModal
        open={addOpen}
        onClose={() => !saving && setAddOpen(false)}
        title="Tambah Developer Baru"
      >
        <form onSubmit={handleCreate} className="vk-form-grid" noValidate>
          <div className="bento-field">
            <label className="bento-label" htmlFor="td-nama">
              Nama Developer
            </label>
            <input
              className="bento-input"
              id="td-nama"
              type="text"
              placeholder="Contoh: PT Graha Mulia"
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              required
            />
          </div>
          <div className="bento-field">
            <label className="bento-label" htmlFor="td-pic">
              Nama Kontak (PIC)
            </label>
            <input
              className="bento-input"
              id="td-pic"
              type="text"
              placeholder="Nama penanggung jawab"
              value={formContact}
              onChange={(e) => setFormContact(e.target.value)}
            />
          </div>
          <div className="bento-field">
            <label className="bento-label" htmlFor="td-telp">
              Nomor Telepon
            </label>
            <input
              className="bento-input"
              id="td-telp"
              type="tel"
              placeholder="08xx-xxxx-xxxx"
              value={formPhone}
              onChange={(e) => setFormPhone(e.target.value)}
            />
          </div>
          <div className="bento-field">
            <label className="bento-label" htmlFor="td-notes">
              Catatan Internal (Opsional)
            </label>
            <textarea
              className="bento-textarea"
              id="td-notes"
              placeholder="Catatan khusus tim sales..."
              value={formNotes}
              onChange={(e) => setFormNotes(e.target.value)}
            />
          </div>
          {formError ? (
            <p className="bento-err" role="alert">
              {formError}
            </p>
          ) : null}
          <div className="vk-modal-actions">
            <button
              type="button"
              disabled={saving}
              onClick={() => setAddOpen(false)}
              className="vk-btn"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="vk-btn vk-btn--primary"
            >
              {saving ? "Menyimpan..." : "Simpan Developer"}
            </button>
          </div>
        </form>
      </AccessibleModal>

      <AccessibleModal
        open={Boolean(editing)}
        onClose={() => !saving && setEditing(null)}
        title="Ubah Data Developer"
      >
        <form onSubmit={handleUpdate} className="vk-form-grid" noValidate>
          <div className="bento-field">
            <label className="bento-label" htmlFor="ud-nama">
              Nama Developer
            </label>
            <input
              className="bento-input"
              id="ud-nama"
              type="text"
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              required
            />
          </div>
          <div className="bento-field">
            <label className="bento-label" htmlFor="ud-pic">
              Nama Kontak (PIC)
            </label>
            <input
              className="bento-input"
              id="ud-pic"
              type="text"
              value={formContact}
              onChange={(e) => setFormContact(e.target.value)}
            />
          </div>
          <div className="bento-field">
            <label className="bento-label" htmlFor="ud-telp">
              Nomor Telepon
            </label>
            <input
              className="bento-input"
              id="ud-telp"
              type="tel"
              value={formPhone}
              onChange={(e) => setFormPhone(e.target.value)}
            />
          </div>
          <div className="bento-field">
            <label className="bento-label" htmlFor="ud-notes">
              Catatan Internal
            </label>
            <textarea
              className="bento-textarea"
              id="ud-notes"
              value={formNotes}
              onChange={(e) => setFormNotes(e.target.value)}
            />
          </div>
          {formError ? (
            <p className="bento-err" role="alert">
              {formError}
            </p>
          ) : null}
          <div className="vk-modal-actions">
            <button
              type="button"
              disabled={saving}
              onClick={() => setEditing(null)}
              className="vk-btn"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="vk-btn vk-btn--primary"
            >
              {saving ? "Menyimpan..." : "Simpan Perubahan"}
            </button>
          </div>
        </form>
      </AccessibleModal>

      <AccessibleModal
        open={Boolean(deleting)}
        onClose={() => !saving && setDeleting(null)}
        title="Hapus Developer Ini?"
      >
        <p className="bento-muted">
          Anda akan menghapus <strong>{deleting?.name}</strong>. Developer yang
          masih terhubung ke perumahan aktif tidak dapat dihapus sebelum
          perumahannya dipindahkan.
        </p>
        <div className="vk-modal-actions">
          <button
            type="button"
            disabled={saving}
            onClick={() => setDeleting(null)}
            className="vk-btn"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleDeleteConfirm()}
            className="vk-btn vk-btn--danger"
          >
            {saving ? "Menghapus..." : "Hapus Developer"}
          </button>
        </div>
      </AccessibleModal>

      <button
        type="button"
        onClick={openAddModal}
        className="vk-btn vk-mobile-fab"
        aria-label="Tambah Developer Baru"
      >
        <Plus aria-hidden="true" />
        <span>Developer</span>
      </button>
    </AppShell>
  );
}
