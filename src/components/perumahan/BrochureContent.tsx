import { ExternalLink, MapPin } from "lucide-react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { RevealCard, RevealSection } from "@/components/motion";
import { ProjectCoverArtwork } from "@/components/perumahan/ProjectCoverArtwork";
import {
  formatBuildingStatus,
  formatHousingType,
  formatPaymentMethod,
  formatRupiah,
} from "@/lib/format";
import type { PublicBrochureProject } from "@/lib/public-brochure";

export function BrochureContent({ project }: { project: PublicBrochureProject }) {
  const startingPrice =
    project.units
      .map((u) => u.price)
      .filter((p): p is number => typeof p === "number" && p > 0)
      .sort((a, b) => a - b)[0] ?? null;

  return (
    <RevealSection className="bento-grid">
      <RevealCard
        className="bento-tile bento-tile--flush bento-span-7 vk-card"
        spotlight
      >
        <div className="bento-media">
          {project.coverPhotoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={project.coverPhotoUrl}
              alt={`Foto utama brosur ${project.name}`}
              width={640}
              height={400}
              className="h-full w-full object-cover"
            />
          ) : (
            <ProjectCoverArtwork
              name={project.name}
              housingType={project.housingType}
              status={project.status}
            />
          )}
        </div>
        <div className="bento-pad">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              <span
                className={`bento-badge ${
                  project.housingType === "subsidi"
                    ? "bento-badge--subsidi"
                    : "bento-badge--komersil"
                }`}
              >
                {formatHousingType(project.housingType)}
              </span>
              <span
                className={`bento-badge ${
                  project.status === "sold_out"
                    ? "bento-badge--danger"
                    : "bento-badge--ok"
                }`}
              >
                {project.status === "sold_out"
                  ? "Habis Terjual"
                  : "Unit Tersedia"}
              </span>
            </div>
            <BrandLogo size={26} />
          </div>
          <h2 className="bento-tile-title text-2xl">{project.name}</h2>
          {project.description ? (
            <p className="bento-muted max-w-[65ch]">{project.description}</p>
          ) : null}
        </div>
      </RevealCard>

      <RevealCard className="bento-tile bento-tile--ink bento-span-5" spotlight>
        <span className="bento-badge bento-badge--ink self-start">
          Highlight Penawaran
        </span>
        <div>
          <div className="text-xs" style={{ color: "var(--vk-ink-muted)" }}>
            Harga Mulai
          </div>
          <p className="bento-kpi text-[28px]">
            {startingPrice !== null
              ? formatRupiah(startingPrice)
              : "Hubungi Sales"}
          </p>
        </div>
        <div
          className="pt-3"
          style={{ borderTop: "1px solid rgba(245, 242, 236, 0.16)" }}
        >
          <div className="text-xs" style={{ color: "var(--vk-ink-muted)" }}>
            Developer
          </div>
          <div
            className="text-[15px] font-bold"
            style={{ color: "var(--vk-ink-text)" }}
          >
            {project.developerName}
          </div>
        </div>
        <div
          className="pt-3"
          style={{ borderTop: "1px solid rgba(245, 242, 236, 0.16)" }}
        >
          <div className="text-xs" style={{ color: "var(--vk-ink-muted)" }}>
            Lokasi
          </div>
          <div className="text-sm" style={{ color: "var(--vk-ink-text)" }}>
            {project.address ? `${project.address}, ` : ""}
            {project.area}
          </div>
        </div>
        {project.mapsUrl ? (
          <div className="mt-auto">
            <a
              href={project.mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="vk-btn vk-btn--primary vk-btn--block"
            >
              <MapPin aria-hidden="true" />
              <span>Buka Lokasi di Google Maps</span>
              <ExternalLink size={16} aria-hidden="true" />
            </a>
          </div>
        ) : null}
      </RevealCard>

      <RevealCard className="bento-tile bento-span-7" spotlight>
        <h2 className="bento-tile-title">Daftar Tipe Unit &amp; Harga</h2>
        {project.units.length === 0 ? (
          <p className="bento-muted">
            Belum ada kelompok unit terdaftar untuk perumahan ini.
          </p>
        ) : (
          <div>
            {project.units.map((unit) => (
              <div key={unit.id} className="bento-row">
                <div>
                  <strong>
                    {unit.blockName ? `${unit.blockName} · ` : ""}Tipe{" "}
                    {unit.typeName}
                  </strong>
                  <p className="bento-muted">
                    {formatBuildingStatus(unit.buildingStatus)} · Tersedia{" "}
                    {unit.unitsAvailable} unit
                  </p>
                </div>
                <span className="bento-num shrink-0">
                  {formatRupiah(unit.price)}
                </span>
              </div>
            ))}
          </div>
        )}
      </RevealCard>

      <RevealCard className="bento-tile bento-span-5" spotlight>
        <h2 className="bento-tile-title">Skema Pembayaran</h2>
        {project.payments.length === 0 ? (
          <p className="bento-muted">
            Skema pembayaran mengikuti konfirmasi tim sales.
          </p>
        ) : (
          <div>
            {project.payments.map((payment) => (
              <div key={payment.id} className="bento-row">
                <div>
                  <strong>{formatPaymentMethod(payment.method)}</strong>
                  <p className="bento-muted">
                    {payment.downPayment !== null
                      ? `DP ${formatRupiah(payment.downPayment)}`
                      : "Tanpa DP / fleksibel"}
                    {payment.tenorMonths
                      ? ` · Tenor ${payment.tenorMonths} bulan`
                      : ""}
                  </p>
                </div>
                {payment.installmentEstimate !== null ? (
                  <span className="bento-num shrink-0">
                    {formatRupiah(payment.installmentEstimate)}/bln
                  </span>
                ) : null}
              </div>
            ))}
          </div>
        )}
        <p className="bento-hint mt-auto">
          Brosur ini otomatis dihasilkan dari katalog resmi dan tidak memuat
          kontak pribadi developer maupun catatan internal tim.
        </p>
      </RevealCard>
    </RevealSection>
  );
}
