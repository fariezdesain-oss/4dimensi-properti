"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  KeyRound,
  Loader2,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  ShieldMinus,
  ShieldOff,
  Trash2,
  Users,
  XCircle,
} from "lucide-react";
import { CollapsibleMotion, RevealCard } from "@/components/motion";
import { AccessibleModal } from "@/components/ui/AccessibleModal";
import {
  isAdminEmail,
  isAdminUser,
  type UserApprovalStatus,
} from "@/lib/admin-auth";
import { formatDateTimeId } from "@/lib/format";
import {
  buildWhatsAppResetMessage,
  normalizeIndonesianWhatsAppNumber,
} from "@/lib/password-reset-utils";
import {
  emitRealtimeDataUpdate,
  useRealtimeSync,
} from "@/lib/use-realtime-sync";

interface ManagedUserRow {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: string;
  approvalStatus: UserApprovalStatus;
  isPrimaryAdmin: boolean;
  createdAt: string;
}

const STATUS_META: Record<
  UserApprovalStatus,
  { label: string; className: string }
> = {
  pending: { label: "Menunggu", className: "bento-badge bento-badge--warn" },
  approved: { label: "Aktif", className: "bento-badge bento-badge--ok" },
  disabled: { label: "Nonaktif", className: "bento-badge bento-badge--danger" },
  rejected: { label: "Ditolak", className: "bento-badge bento-badge--danger" },
};

type ConfirmAction =
  | { kind: "promote"; user: ManagedUserRow }
  | { kind: "demote"; user: ManagedUserRow }
  | { kind: "disable"; user: ManagedUserRow }
  | { kind: "delete"; user: ManagedUserRow }
  | null;

export function AdminUsersPanel({
  userEmail,
  userRole,
}: {
  userEmail?: string | null;
  userRole?: string | null;
}) {
  const isAdmin = isAdminUser({ email: userEmail, role: userRole });
  const contentId = useId();
  const userToggledRef = useRef(false);

  const [expanded, setExpanded] = useState(false);
  const [users, setUsers] = useState<ManagedUserRow[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [currentUserIsPrimaryAdmin, setCurrentUserIsPrimaryAdmin] = useState(
    isAdminEmail(userEmail)
  );
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);
  const [disableConfirmed, setDisableConfirmed] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [resetLinkModal, setResetLinkModal] = useState<{
    user: ManagedUserRow;
    resetUrl: string;
    expiresAt: string;
  } | null>(null);
  const [copiedMode, setCopiedMode] = useState<"url" | "wa" | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      window.location.hash === "#kelola-tim-sales"
    ) {
      userToggledRef.current = true;
      const timer = window.setTimeout(() => {
        setExpanded(true);
      }, 0);
      return () => window.clearTimeout(timer);
    }
  }, []);

  const loadUsers = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!isAdmin) return;
      const silent = options?.silent ?? false;
      if (!silent) {
        setLoading(true);
        setErrorMsg(null);
      }
      try {
        const res = await fetch("/api/admin/users", { cache: "no-store" });
        if (res.status === 403) {
          return;
        }
        const data = (await res.json()) as {
          users?: ManagedUserRow[];
          currentUserId?: string | null;
          currentUserIsPrimaryAdmin?: boolean;
          error?: string;
        };
        if (!res.ok || !data.users) {
          if (!silent) {
            setErrorMsg(data.error ?? "Gagal memuat daftar akun tim sales.");
          }
          return;
        }
        setUsers(data.users);
        if (data.currentUserId !== undefined) {
          setCurrentUserId(data.currentUserId);
        }
        if (typeof data.currentUserIsPrimaryAdmin === "boolean") {
          setCurrentUserIsPrimaryAdmin(data.currentUserIsPrimaryAdmin);
        }
        const nextPending = data.users.filter(
          (u) => u.approvalStatus === "pending"
        ).length;
        if (nextPending > 0 && !userToggledRef.current) {
          setExpanded(true);
        }
      } catch {
        if (!silent) {
          setErrorMsg("Koneksi terputus saat memuat daftar akun tim sales.");
        }
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [isAdmin]
  );

  useEffect(() => {
    if (!isAdmin) return;
    const timer = window.setTimeout(() => {
      void loadUsers();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [isAdmin, loadUsers]);

  useRealtimeSync(
    () => loadUsers({ silent: true }),
    { enabled: isAdmin, intervalMs: 15_000 }
  );

  if (!isAdmin) {
    return null;
  }

  function handleToggleExpanded() {
    userToggledRef.current = true;
    setExpanded((prev) => !prev);
  }

  async function patchUser(
    target: ManagedUserRow,
    payload: { approvalStatus?: UserApprovalStatus; role?: "admin" | "sales" },
    successText: string
  ) {
    setBusyId(target.id);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/admin/users/${target.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        user?: { role?: string; approvalStatus?: UserApprovalStatus };
        error?: string;
      };
      if (!res.ok) {
        setErrorMsg(data.error ?? "Gagal memperbarui akun.");
        return;
      }
      setUsers((prev) =>
        prev.map((row) =>
          row.id === target.id
            ? {
                ...row,
                approvalStatus:
                  data.user?.approvalStatus ??
                  payload.approvalStatus ??
                  row.approvalStatus,
                role: data.user?.role ?? payload.role ?? row.role,
              }
            : row
        )
      );
      setStatusMsg(successText);
      emitRealtimeDataUpdate();
    } catch {
      setErrorMsg("Koneksi bermasalah saat memperbarui akun.");
    } finally {
      setBusyId(null);
    }
  }

  async function deleteUserPermanently(target: ManagedUserRow) {
    setBusyId(target.id);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/admin/users/${target.id}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? "Gagal menghapus akun secara permanen.");
        return;
      }
      setUsers((prev) => prev.filter((row) => row.id !== target.id));
      setStatusMsg(
        `Akun ${target.name} (${target.email}) berhasil dihapus permanen dari database.`
      );
      emitRealtimeDataUpdate();
    } catch {
      setErrorMsg("Koneksi bermasalah saat menghapus akun.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleGenerateResetLink(target: ManagedUserRow) {
    setBusyId(target.id);
    setStatusMsg(null);
    setErrorMsg(null);
    setCopiedMode(null);
    try {
      const res = await fetch(`/api/admin/users/${target.id}/reset-link`, {
        method: "POST",
      });
      const data = (await res.json()) as {
        resetUrl?: string;
        expiresAt?: string;
        error?: string;
      };
      if (!res.ok || !data.resetUrl || !data.expiresAt) {
        setErrorMsg(
          data.error ?? "Gagal membuat tautan reset password untuk akun ini."
        );
        return;
      }
      setResetLinkModal({
        user: target,
        resetUrl: data.resetUrl,
        expiresAt: data.expiresAt,
      });
    } catch {
      setErrorMsg("Koneksi bermasalah saat membuat tautan reset password.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleCopyText(text: string, mode: "url" | "wa") {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMode(mode);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedMode(null);
      }, 2000);
    } catch {
      setErrorMsg(
        "Gagal menyalin otomatis. Silakan blok lalu salin tautan secara manual."
      );
    }
  }

  function openConfirmAction(next: ConfirmAction) {
    setDisableConfirmed(false);
    setDeleteConfirmText("");
    setConfirmAction(next);
  }

  function closeConfirmAction() {
    setDisableConfirmed(false);
    setDeleteConfirmText("");
    setConfirmAction(null);
  }

  async function handleConfirmModalAction() {
    if (!confirmAction) return;
    if (confirmAction.kind === "disable" && !disableConfirmed) return;
    if (
      confirmAction.kind === "delete" &&
      deleteConfirmText.trim().toUpperCase() !== "HAPUS"
    ) {
      return;
    }
    const action = confirmAction;
    closeConfirmAction();
    if (action.kind === "promote") {
      await patchUser(
        action.user,
        { role: "admin" },
        `Akun ${action.user.name} (${action.user.email}) berhasil dijadikan Admin.`
      );
    } else if (action.kind === "demote") {
      await patchUser(
        action.user,
        { role: "sales" },
        `Peran Admin pada ${action.user.name} (${action.user.email}) berhasil dicabut.`
      );
    } else if (action.kind === "disable") {
      await patchUser(
        action.user,
        { approvalStatus: "disabled" },
        `Akun ${action.user.name} (${action.user.email}) berhasil dinonaktifkan.`
      );
    } else if (action.kind === "delete") {
      await deleteUserPermanently(action.user);
    }
  }

  const pendingCount = users.filter((u) => u.approvalStatus === "pending").length;
  const adminCount = users.filter(
    (u) => u.isPrimaryAdmin || u.role === "admin"
  ).length;

  return (
    <div id="kelola-tim-sales" className="bento-span-12 scroll-mt-20">
      <RevealCard className="bento-tile" spotlight>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="bento-badge">
                <ShieldCheck size={14} aria-hidden="true" />
                <span>Khusus Admin</span>
              </span>
              <span className="bento-badge">{users.length} Akun</span>
              <span className="bento-badge">{adminCount} Admin</span>
              {pendingCount > 0 ? (
                <span className="bento-badge bento-badge--warn">
                  {pendingCount} Menunggu Persetujuan
                </span>
              ) : null}
            </div>
            <h2 className="bento-tile-title text-lg mt-2 flex items-center gap-2">
              <Users size={18} aria-hidden="true" />
              <span>Kelola Persetujuan Akun Tim Sales</span>
            </h2>
            <CollapsibleMotion open={expanded}>
              <p className="bento-muted text-sm">
                Setiap pendaftar baru di <code>/daftar</code> otomatis terkunci
                dengan status menunggu sampai Anda setujui di sini.
              </p>
            </CollapsibleMotion>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 shrink-0 self-end sm:self-center">
            {expanded ? (
              <button
                type="button"
                onClick={() => void loadUsers()}
                disabled={loading}
                className="vk-btn"
              >
                <RefreshCw
                  size={15}
                  className={loading ? "animate-spin" : ""}
                  aria-hidden="true"
                />
                <span>Muat Ulang</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={handleToggleExpanded}
              aria-expanded={expanded}
              aria-controls={contentId}
              className="vk-btn"
            >
              <ChevronDown
                size={16}
                className={`transition-transform duration-300 ${expanded ? "rotate-180" : ""}`}
                aria-hidden="true"
              />
              <span>{expanded ? "Sembunyikan" : "Tampilkan"}</span>
            </button>
          </div>
        </div>

        {statusMsg ? (
          <div className="bento-banner bento-banner--ok" role="status">
            <span>{statusMsg}</span>
          </div>
        ) : null}

        {errorMsg ? (
          <div className="bento-banner bento-banner--err" role="alert">
            <span>{errorMsg}</span>
          </div>
        ) : null}

        <CollapsibleMotion
          open={expanded}
          id={contentId}
          innerClassName="flex flex-col gap-2"
        >
            {loading && users.length === 0 ? (
              <div className="bento-muted flex items-center gap-2 py-3 text-sm">
                <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                <span>Memuat daftar akun tim sales...</span>
              </div>
            ) : users.length === 0 ? (
              <p className="bento-muted text-sm py-2">
                Belum ada akun terdaftar.
              </p>
            ) : (
              users.map((row) => {
                const meta = STATUS_META[row.approvalStatus];
                const isBusy = busyId === row.id;
                const isSelf = currentUserId === row.id;
                const isCoAdmin = !row.isPrimaryAdmin && row.role === "admin";
                const canManageRow =
                  !row.isPrimaryAdmin &&
                  !isSelf &&
                  (!isCoAdmin || currentUserIsPrimaryAdmin);
                const canToggleRole =
                  currentUserIsPrimaryAdmin &&
                  !row.isPrimaryAdmin &&
                  !isSelf &&
                  row.approvalStatus === "approved";

                return (
                  <div
                    key={row.id}
                    className="flex flex-col gap-2.5 rounded-xl border p-3 sm:flex-row sm:items-center sm:justify-between"
                    style={{
                      borderColor: "var(--vk-color-border)",
                      backgroundColor: "var(--vk-color-surface-alt)",
                    }}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-sm truncate">
                          {row.name}
                        </span>
                        <span className={meta.className}>{meta.label}</span>
                        {row.isPrimaryAdmin ? (
                          <span className="bento-badge">Admin Utama</span>
                        ) : isCoAdmin ? (
                          <span className="bento-badge">Admin</span>
                        ) : null}
                      </div>
                      <div className="bento-muted text-xs truncate mt-0.5">
                        {row.email}
                        {row.phone ? ` · ${row.phone}` : ""}
                        {` · Daftar ${formatDateTimeId(row.createdAt)}`}
                      </div>
                    </div>

                    {canManageRow ? (
                      <div className="flex flex-wrap items-center justify-end gap-2 shrink-0 self-end sm:self-center">
                        {row.approvalStatus === "pending" ? (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void patchUser(
                                  row,
                                  { approvalStatus: "approved" },
                                  `Akun ${row.name} (${row.email}) berhasil disetujui & diaktifkan.`
                                )
                              }
                              className="vk-btn vk-btn--primary !min-h-[40px] sm:!min-h-[36px] !px-3 text-xs"
                            >
                              <CheckCircle2 size={14} aria-hidden="true" />
                              <span>Setujui</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void patchUser(
                                  row,
                                  { approvalStatus: "rejected" },
                                  `Akun ${row.name} (${row.email}) berhasil ditolak.`
                                )
                              }
                              className="vk-btn vk-btn--danger !min-h-[40px] sm:!min-h-[36px] !px-3 text-xs"
                            >
                              <XCircle size={14} aria-hidden="true" />
                              <span>Tolak</span>
                            </button>
                          </>
                        ) : row.approvalStatus === "approved" ? (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleGenerateResetLink(row)}
                              className="vk-btn !min-h-[40px] sm:!min-h-[36px] !px-3 text-xs"
                            >
                              <KeyRound size={14} aria-hidden="true" />
                              <span>Link Reset</span>
                            </button>
                            {canToggleRole ? (
                              isCoAdmin ? (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    openConfirmAction({
                                      kind: "demote",
                                      user: row,
                                    })
                                  }
                                  className="vk-btn !min-h-[40px] sm:!min-h-[36px] !px-3 text-xs !bg-[#7C4A1D] !border-[#7C4A1D] !text-white hover:!bg-[#643A15]"
                                >
                                  <ShieldMinus size={14} aria-hidden="true" />
                                  <span>Cabut Admin</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    openConfirmAction({
                                      kind: "promote",
                                      user: row,
                                    })
                                  }
                                  className="vk-btn vk-btn--primary !min-h-[40px] sm:!min-h-[36px] !px-3 text-xs"
                                >
                                  <ShieldCheck size={14} aria-hidden="true" />
                                  <span>Jadikan Admin</span>
                                </button>
                              )
                            ) : null}
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                openConfirmAction({
                                  kind: "disable",
                                  user: row,
                                })
                              }
                              className="vk-btn vk-btn--danger !min-h-[40px] sm:!min-h-[36px] !px-3 text-xs"
                            >
                              <ShieldOff size={14} aria-hidden="true" />
                              <span>Nonaktifkan</span>
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void patchUser(
                                  row,
                                  { approvalStatus: "approved" },
                                  `Akun ${row.name} (${row.email}) berhasil diaktifkan kembali.`
                                )
                              }
                              className="vk-btn vk-btn--primary !min-h-[40px] sm:!min-h-[36px] !px-3 text-xs"
                            >
                              <CheckCircle2 size={14} aria-hidden="true" />
                              <span>Aktifkan</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                openConfirmAction({
                                  kind: "delete",
                                  user: row,
                                })
                              }
                              className="vk-btn vk-btn--danger !min-h-[40px] sm:!min-h-[36px] !px-3 text-xs"
                            >
                              <Trash2 size={14} aria-hidden="true" />
                              <span>Hapus</span>
                            </button>
                          </>
                        )}
                      </div>
                    ) : null}
                  </div>
                );
              })
            )}
        </CollapsibleMotion>
      </RevealCard>

      <AccessibleModal
        open={resetLinkModal !== null}
        onClose={() => {
          setResetLinkModal(null);
          setCopiedMode(null);
        }}
        title="Tautan Reset Password"
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setResetLinkModal(null);
                setCopiedMode(null);
              }}
              className="vk-btn"
            >
              Tutup
            </button>
          </div>
        }
      >
        {resetLinkModal ? (() => {
          const waMessage = buildWhatsAppResetMessage({
            recipientName: resetLinkModal.user.name,
            resetUrl: resetLinkModal.resetUrl,
          });
          const waNumber = normalizeIndonesianWhatsAppNumber(
            resetLinkModal.user.phone
          );
          return (
            <div className="flex flex-col gap-3 text-sm">
              <p className="bento-muted">
                Bagikan tautan reset password ini kepada{" "}
                <strong>{resetLinkModal.user.name}</strong> (
                {resetLinkModal.user.email}). Tautan hanya dapat digunakan{" "}
                <strong>satu kali</strong> dan berlaku hingga{" "}
                <strong>{formatDateTimeId(resetLinkModal.expiresAt)}</strong>.
              </p>

              <div className="bento-field">
                <label className="bento-label" htmlFor="admin-reset-link-input">
                  Tautan Reset Sekali Pakai
                </label>
                <input
                  id="admin-reset-link-input"
                  type="text"
                  readOnly
                  value={resetLinkModal.resetUrl}
                  onFocus={(e) => e.currentTarget.select()}
                  className="bento-input text-xs"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void handleCopyText(resetLinkModal.resetUrl, "url")
                  }
                  className="vk-btn vk-btn--primary !min-h-[40px] !px-3.5 text-xs"
                >
                  {copiedMode === "url" ? (
                    <Check size={14} aria-hidden="true" />
                  ) : (
                    <Copy size={14} aria-hidden="true" />
                  )}
                  <span>
                    {copiedMode === "url" ? "Tautan Disalin" : "Salin Tautan"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyText(waMessage, "wa")}
                  className="vk-btn !min-h-[40px] !px-3.5 text-xs"
                >
                  {copiedMode === "wa" ? (
                    <Check size={14} aria-hidden="true" />
                  ) : (
                    <Copy size={14} aria-hidden="true" />
                  )}
                  <span>
                    {copiedMode === "wa"
                      ? "Pesan WA Disalin"
                      : "Salin Pesan WA"}
                  </span>
                </button>
                {waNumber ? (
                  <a
                    href={`https://wa.me/${waNumber}?text=${encodeURIComponent(waMessage)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="vk-btn !min-h-[40px] !px-3.5 text-xs"
                  >
                    <MessageCircle size={14} aria-hidden="true" />
                    <span>Buka WhatsApp</span>
                  </a>
                ) : null}
              </div>
            </div>
          );
        })() : null}
      </AccessibleModal>

      <AccessibleModal
        open={confirmAction !== null}
        onClose={closeConfirmAction}
        title={
          confirmAction?.kind === "promote"
            ? "Jadikan Akun sebagai Admin?"
            : confirmAction?.kind === "demote"
              ? "Cabut Peran Admin?"
              : confirmAction?.kind === "disable"
                ? "Nonaktifkan Akun Tim Sales?"
                : "Hapus Akun Secara Permanen?"
        }
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={closeConfirmAction}
              className="vk-btn"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={
                busyId !== null ||
                (confirmAction?.kind === "disable" && !disableConfirmed) ||
                (confirmAction?.kind === "delete" &&
                  deleteConfirmText.trim().toUpperCase() !== "HAPUS")
              }
              onClick={() => void handleConfirmModalAction()}
              className={`vk-btn ${
                confirmAction?.kind === "promote"
                  ? "vk-btn--primary"
                  : confirmAction?.kind === "demote"
                    ? "!bg-[#7C4A1D] !border-[#7C4A1D] !text-white hover:!bg-[#643A15]"
                    : "vk-btn--danger"
              }`}
            >
              {confirmAction?.kind === "promote"
                ? "Ya, Jadikan Admin"
                : confirmAction?.kind === "demote"
                  ? "Ya, Cabut Admin"
                  : confirmAction?.kind === "disable"
                    ? "Ya, Nonaktifkan"
                    : "Ya, Hapus Permanen"}
            </button>
          </div>
        }
      >
        {confirmAction ? (
          <div className="flex flex-col gap-3 text-sm">
            {confirmAction.kind === "disable" ||
            confirmAction.kind === "delete" ? (
              <div
                className="rounded-xl border px-3 py-2.5"
                style={{
                  borderColor: "var(--vk-color-border)",
                  backgroundColor: "var(--vk-color-surface-alt)",
                }}
              >
                <div
                  className="font-semibold text-sm"
                  style={{ color: "var(--vk-color-text)" }}
                >
                  {confirmAction.user.name}
                </div>
                <div className="bento-muted text-xs mt-0.5">
                  {confirmAction.user.email}
                </div>
              </div>
            ) : null}

            <p className="bento-muted">
              {confirmAction.kind === "promote"
                ? `Akun ${confirmAction.user.name} (${confirmAction.user.email}) akan memiliki akses Admin untuk menyetujui, menolak, menonaktifkan, dan menghapus akun sales nonaktif. Hanya Anda sebagai Admin Utama yang dapat mencabut peran ini.`
                : confirmAction.kind === "demote"
                  ? `Peran Admin pada ${confirmAction.user.name} (${confirmAction.user.email}) akan dikembalikan menjadi akun sales biasa.`
                  : confirmAction.kind === "disable"
                    ? "Sesi login aktif akan segera keluar dan jalur MCP pribadi dicabut. Akun ini masih dapat diaktifkan kembali kapan saja."
                    : "Akun akan dihapus permanen dari database beserta sesi, kredensial, dan tautan pribadinya. Tindakan ini tidak dapat dibatalkan, namun riwayat penjualan tim tetap aman tersimpan."}
            </p>

            {confirmAction.kind === "disable" ? (
              <label
                htmlFor="confirm-disable-user-checkbox"
                className="flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-sm cursor-pointer select-none"
                style={{
                  borderColor: "var(--vk-color-border)",
                  backgroundColor: "var(--vk-color-surface)",
                }}
              >
                <input
                  id="confirm-disable-user-checkbox"
                  type="checkbox"
                  checked={disableConfirmed}
                  onChange={(e) => setDisableConfirmed(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-[#0F4C3A]"
                />
                <span>Saya yakin ingin menonaktifkan akun ini.</span>
              </label>
            ) : null}

            {confirmAction.kind === "delete" ? (
              <div className="bento-field">
                <label
                  className="bento-label"
                  htmlFor="confirm-delete-user-input"
                >
                  Ketik HAPUS untuk mengonfirmasi penghapusan permanen
                </label>
                <input
                  id="confirm-delete-user-input"
                  type="text"
                  autoComplete="off"
                  placeholder="Ketik HAPUS"
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value)}
                  className="bento-input"
                />
              </div>
            ) : null}
          </div>
        ) : null}
      </AccessibleModal>
    </div>
  );
}
