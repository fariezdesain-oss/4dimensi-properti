import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { and, asc, desc, eq, ilike, inArray, ne, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  developers,
  paymentOptions,
  photos,
  projects,
  unitListings,
} from "@/db/schema";
import { getFullUrl, getThumbnailUrl } from "@/lib/cloudinary-urls";
import {
  clearMcpReadCache,
  getOrSetMcpCache,
  MCP_READ_CACHE_TTL_MS,
} from "@/lib/mcp-cache";
import {
  createAndPushNotifications,
  shouldNotifyMapsRequest,
} from "@/lib/notifications";
import {
  formatPropertyType,
  formatUnitPrice,
  getSoldVerb,
  getUnitConditionBadgeLabel,
  normalizePropertyType,
  supportsBuildingStatus,
  supportsHousingType,
} from "@/lib/property-type";

const HIDDEN_MAPS_INSTRUCTION =
  "Tautan Google Maps disembunyikan untuk publik. Sampaikan dengan ramah bahwa titik lokasi akan segera dikirimkan langsung (contoh: 'Oke, segera saya infokan/kirimkan lokasinya ya') dan jangan membagikan link maps.";

export { clearMcpReadCache, getOrSetMcpCache, MCP_READ_CACHE_TTL_MS };

function asJsonTextResult(payload: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(payload),
      },
    ],
  };
}

export const cariPerumahanInputShape = {
  daerah: z
    .string()
    .trim()
    .max(100)
    .optional()
    .describe("Filter nama daerah/kecamatan atau kata kunci nama properti."),
  kategori: z
    .enum(["perumahan", "kavling", "kontrakan"])
    .optional()
    .describe("Kategori properti: perumahan, kavling, atau kontrakan."),
  jenis: z
    .enum(["subsidi", "komersil", "campuran"])
    .optional()
    .describe("Jenis perumahan: subsidi, komersil, atau campuran (keduanya)."),
  tipe: z
    .string()
    .trim()
    .max(60)
    .optional()
    .describe("Filter tipe unit rumah (contoh: 36/72)."),
  status_bangunan: z
    .enum(["siap_huni", "indent", "siap_bangun"])
    .optional()
    .describe("Jenis kondisi bangunan: siap_huni, indent, atau siap_bangun."),
  metode_pembayaran: z
    .enum(["kpr", "cash", "tempo"])
    .optional()
    .describe("Metode pembayaran yang tersedia: kpr, cash, atau tempo."),
  harga_maks: z
    .number()
    .positive()
    .optional()
    .describe("Harga unit maksimal dalam Rupiah (contoh: 200000000)."),
  status: z
    .enum(["active", "sold_out", "semua"])
    .optional()
    .default("active")
    .describe("Status penjualan perumahan (default: active)."),
  limit: z
    .number()
    .int()
    .min(1)
    .max(5)
    .optional()
    .default(5)
    .describe("Jumlah maksimal hasil yang dikembalikan (maksimal 5)."),
};

export const detailPerumahanInputShape = {
  project_id: z
    .string()
    .uuid()
    .optional()
    .describe("UUID perumahan yang ingin dilihat detailnya."),
  nama: z
    .string()
    .trim()
    .max(120)
    .optional()
    .describe("Nama perumahan jika UUID belum diketahui."),
};

const cariInputSchema = z.object(cariPerumahanInputShape);
const detailInputSchema = z.object(detailPerumahanInputShape);

export async function executeCariPerumahan(
  rawInput: z.infer<typeof cariInputSchema>
) {
  const input = cariInputSchema.parse(rawInput);
  const cacheKey = `cari:${JSON.stringify(input)}`;

  return getOrSetMcpCache(cacheKey, async () => {
    const projectConditions = [];
    if (input.status !== "semua") {
      projectConditions.push(eq(projects.status, input.status));
    }
    if (input.kategori) {
      projectConditions.push(eq(projects.propertyType, input.kategori));
    }
    if (input.status_bangunan) {
      projectConditions.push(ne(projects.propertyType, "kavling"));
    }
    if (input.jenis) {
      projectConditions.push(eq(projects.propertyType, "perumahan"));
      if (input.jenis === "campuran") {
        projectConditions.push(eq(projects.housingType, "campuran"));
      } else {
        projectConditions.push(
          inArray(projects.housingType, [input.jenis, "campuran"])
        );
      }
    }
    const areaFilter = input.daerah?.toLowerCase();
    if (areaFilter) {
      const pattern = `%${areaFilter}%`;
      projectConditions.push(
        or(
          ilike(projects.name, pattern),
          ilike(projects.area, pattern),
          ilike(projects.address, pattern)
        )
      );
    }

    const projectRows = await db
      .select({
        id: projects.id,
        name: projects.name,
        developerName: developers.name,
        area: projects.area,
        address: projects.address,
        mapsUrl: projects.mapsUrl,
        hideMaps: projects.hideMaps,
        propertyType: projects.propertyType,
        housingType: projects.housingType,
        status: projects.status,
        coverPhotoId: projects.coverPhotoId,
      })
      .from(projects)
      .leftJoin(developers, eq(projects.developerId, developers.id))
      .where(
        projectConditions.length > 0 ? and(...projectConditions) : undefined
      )
      .orderBy(desc(projects.updatedAt));

    const filteredProjects = projectRows.filter((proj) => {
      const propType = normalizePropertyType(proj.propertyType);
      if (input.kategori && propType !== input.kategori) {
        return false;
      }
      if (input.status_bangunan && !supportsBuildingStatus(propType)) {
        return false;
      }
      if (input.jenis) {
        if (propType !== "perumahan") return false;
        if (input.jenis === "campuran") {
          if (proj.housingType !== "campuran") return false;
        } else if (
          proj.housingType !== input.jenis &&
          proj.housingType !== "campuran"
        ) {
          return false;
        }
      }
      if (areaFilter) {
        const hay = `${proj.name} ${proj.area} ${proj.address ?? ""}`.toLowerCase();
        if (!hay.includes(areaFilter)) return false;
      }
      return true;
    });

    if (filteredProjects.length === 0) {
      return {
        ditemukan: 0,
        pesan: "Perumahan yang sesuai kriteria pencarian tidak ditemukan.",
        hasil: [],
      };
    }

    const projectIds = filteredProjects.map((p) => p.id);
    const [unitRows, paymentRows, photoRows] = await Promise.all([
      db
        .select({
          id: unitListings.id,
          projectId: unitListings.projectId,
          blockName: unitListings.blockName,
          typeName: unitListings.typeName,
          buildingStatus: unitListings.buildingStatus,
          unitsTotal: unitListings.unitsTotal,
          unitsAvailable: unitListings.unitsAvailable,
          price: unitListings.price,
          rentPeriod: unitListings.rentPeriod,
        })
        .from(unitListings)
        .where(inArray(unitListings.projectId, projectIds)),
      db
        .select({
          projectId: paymentOptions.projectId,
          method: paymentOptions.method,
        })
        .from(paymentOptions)
        .where(inArray(paymentOptions.projectId, projectIds)),
      db
        .select({
          id: photos.id,
          projectId: photos.projectId,
          url: photos.url,
          isCover: photos.isCover,
        })
        .from(photos)
        .where(inArray(photos.projectId, projectIds))
        .orderBy(asc(photos.sortOrder)),
    ]);

    const unitsByProject = new Map<string, typeof unitRows>();
    for (const unit of unitRows) {
      const bucket = unitsByProject.get(unit.projectId) ?? [];
      bucket.push(unit);
      unitsByProject.set(unit.projectId, bucket);
    }

    const paymentsByProject = new Map<string, Set<string>>();
    for (const payment of paymentRows) {
      const bucket = paymentsByProject.get(payment.projectId) ?? new Set<string>();
      bucket.add(payment.method);
      paymentsByProject.set(payment.projectId, bucket);
    }

    const photoById = new Map<string, (typeof photoRows)[number]>();
    const coverByProject = new Map<string, (typeof photoRows)[number]>();
    const firstPhotoByProject = new Map<string, (typeof photoRows)[number]>();
    for (const photo of photoRows) {
      photoById.set(photo.id, photo);
      if (photo.projectId) {
        if (!firstPhotoByProject.has(photo.projectId)) {
          firstPhotoByProject.set(photo.projectId, photo);
        }
        if (photo.isCover && !coverByProject.has(photo.projectId)) {
          coverByProject.set(photo.projectId, photo);
        }
      }
    }

    const tipeQuery = input.tipe?.toLowerCase();
    const results = [];

    for (const proj of filteredProjects) {
      const projUnits = unitsByProject.get(proj.id) ?? [];
      const projPayments = Array.from(paymentsByProject.get(proj.id) ?? []);

      if (
        input.metode_pembayaran &&
        !projPayments.includes(input.metode_pembayaran)
      ) {
        continue;
      }

      const matchingUnits = projUnits.filter((u) => {
        if (tipeQuery && !u.typeName.toLowerCase().includes(tipeQuery)) {
          return false;
        }
        if (
          input.status_bangunan &&
          u.buildingStatus !== input.status_bangunan
        ) {
          return false;
        }
        if (input.harga_maks !== undefined) {
          if (u.price === null || Number(u.price) > input.harga_maks) {
            return false;
          }
        }
        return true;
      });

      const needsUnitFilter = Boolean(
        tipeQuery || input.status_bangunan || input.harga_maks !== undefined
      );
      if (needsUnitFilter && matchingUnits.length === 0) {
        continue;
      }

      const prices = (needsUnitFilter ? matchingUnits : projUnits)
        .map((u) => (u.price !== null ? Number(u.price) : null))
        .filter((n): n is number => n !== null && Number.isFinite(n));
      const minUnitWithPrice = (needsUnitFilter ? matchingUnits : projUnits)
        .filter((u) => u.price !== null && Number.isFinite(Number(u.price)))
        .sort((a, b) => Number(a.price) - Number(b.price))[0];
      const propType = normalizePropertyType(proj.propertyType);

      const totalTersedia = projUnits.reduce(
        (sum, u) => sum + u.unitsAvailable,
        0
      );

      const coverRow =
        (proj.coverPhotoId ? photoById.get(proj.coverPhotoId) : undefined) ??
        coverByProject.get(proj.id) ??
        firstPhotoByProject.get(proj.id);

      const mapsHidden = Boolean(proj.hideMaps && proj.mapsUrl?.trim());
      results.push({
        id: proj.id,
        nama: proj.name,
        developer: proj.developerName ?? null,
        daerah: proj.area,
        kategori: formatPropertyType(propType),
        jenis: supportsHousingType(propType) ? proj.housingType : null,
        status: proj.status,
        totalUnitTersedia: totalTersedia,
        hargaMulai: prices.length > 0 ? Math.min(...prices) : null,
        hargaMulaiLabel: minUnitWithPrice
          ? formatUnitPrice(
              Number(minUnitWithPrice.price),
              propType,
              minUnitWithPrice.rentPeriod
            )
          : null,
        metodePembayaran: projPayments,
        tautanMaps: mapsHidden ? null : proj.mapsUrl,
        mapsDisembunyikan: mapsHidden,
        ...(mapsHidden ? { instruksiMaps: HIDDEN_MAPS_INSTRUCTION } : {}),
        thumbnailSampul: coverRow ? getThumbnailUrl(coverRow.url) : null,
      });

      if (results.length >= Math.min(input.limit, 5)) {
        break;
      }
    }

    if (results.length === 0) {
      return {
        ditemukan: 0,
        pesan: "Perumahan yang sesuai kriteria pencarian tidak ditemukan.",
        hasil: [],
      };
    }

    return {
      ditemukan: results.length,
      hasil: results,
    };
  });
}

export async function executeDetailPerumahan(
  rawInput: z.infer<typeof detailInputSchema>,
  options?: { ownerId?: string }
) {
  const input = detailInputSchema.parse(rawInput);
  if (!input.project_id && !input.nama) {
    return {
      ditemukan: false,
      pesan: "Berikan project_id atau nama perumahan yang ingin dicari.",
    };
  }

  const cacheKey = `detail:${input.project_id ?? ""}:${(input.nama ?? "").toLowerCase()}`;

  const result = await getOrSetMcpCache(cacheKey, async () => {
    const projectRows = await db
      .select({
        id: projects.id,
        name: projects.name,
        developerName: developers.name,
        area: projects.area,
        address: projects.address,
        mapsUrl: projects.mapsUrl,
        hideMaps: projects.hideMaps,
        propertyType: projects.propertyType,
        housingType: projects.housingType,
        status: projects.status,
        description: projects.description,
        paymentNotes: projects.paymentNotes,
        coverPhotoId: projects.coverPhotoId,
      })
      .from(projects)
      .leftJoin(developers, eq(projects.developerId, developers.id))
      .where(
        input.project_id
          ? eq(projects.id, input.project_id)
          : input.nama?.trim()
            ? ilike(projects.name, `%${input.nama.trim()}%`)
            : undefined
      )
      .limit(1);

    const target = projectRows[0];

    if (!target) {
      return {
        ditemukan: false,
        pesan: "Perumahan tidak ditemukan.",
      };
    }

    const [units, payments, photoRows] = await Promise.all([
      db
        .select({
          id: unitListings.id,
          blockName: unitListings.blockName,
          typeName: unitListings.typeName,
          buildingStatus: unitListings.buildingStatus,
          unitsTotal: unitListings.unitsTotal,
          unitsAvailable: unitListings.unitsAvailable,
          price: unitListings.price,
          rentPeriod: unitListings.rentPeriod,
          landArea: unitListings.landArea,
          buildingArea: unitListings.buildingArea,
          bedrooms: unitListings.bedrooms,
          bathrooms: unitListings.bathrooms,
        })
        .from(unitListings)
        .where(eq(unitListings.projectId, target.id))
        .orderBy(asc(unitListings.blockName), asc(unitListings.typeName)),
      db
        .select({
          unitListingId: paymentOptions.unitListingId,
          method: paymentOptions.method,
          downPayment: paymentOptions.downPayment,
          tenorMonths: paymentOptions.tenorMonths,
          installmentEstimate: paymentOptions.installmentEstimate,
          notes: paymentOptions.notes,
        })
        .from(paymentOptions)
        .where(eq(paymentOptions.projectId, target.id)),
      db
        .select({
          id: photos.id,
          url: photos.url,
          isCover: photos.isCover,
        })
        .from(photos)
        .where(eq(photos.projectId, target.id))
        .orderBy(asc(photos.sortOrder)),
    ]);

    const coverRow =
      (target.coverPhotoId
        ? photoRows.find((p) => p.id === target.coverPhotoId)
        : undefined) ??
      photoRows.find((p) => p.isCover) ??
      photoRows[0];

    const mapsHidden = Boolean(target.hideMaps && target.mapsUrl?.trim());
    const targetPropType = normalizePropertyType(target.propertyType);

    return {
      ditemukan: true,
      perumahan: {
        id: target.id,
        nama: target.name,
        developer: target.developerName ?? null,
        daerah: target.area,
        alamat: target.address,
        kategori: formatPropertyType(targetPropType),
        jenis: supportsHousingType(targetPropType) ? target.housingType : null,
        status: target.status,
        deskripsi: target.description,
        catatanPembayaran:
          target.paymentNotes?.trim() ||
          payments.find((p) => typeof p.notes === "string" && p.notes.trim())
            ?.notes ||
          null,
        tautanMaps: mapsHidden ? null : target.mapsUrl,
        mapsDisembunyikan: mapsHidden,
        ...(mapsHidden ? { instruksiMaps: HIDDEN_MAPS_INSTRUCTION } : {}),
        thumbnailSampul: coverRow ? getThumbnailUrl(coverRow.url) : null,
        fotoFullSampul: coverRow ? getFullUrl(coverRow.url) : null,
        totalUnitTersedia: units.reduce((s, u) => s + u.unitsAvailable, 0),
        unit: units.map((u) => ({
          id: u.id,
          blok: u.blockName,
          tipe: u.typeName,
          jenisBangunan: getUnitConditionBadgeLabel(
            targetPropType,
            u.buildingStatus
          ),
          total: u.unitsTotal,
          tersedia: u.unitsAvailable,
          harga: u.price !== null ? Number(u.price) : null,
          hargaLabel: formatUnitPrice(u.price, targetPropType, u.rentPeriod),
          periodeSewa: targetPropType === "kontrakan" ? (u.rentPeriod ?? "monthly") : null,
          luasTanahM2: u.landArea,
          luasBangunanM2: u.buildingArea,
          kamarTidur: u.bedrooms,
          kamarMandi: u.bathrooms,
        })),
        pembayaran: payments.map((pay) => ({
          unitId: pay.unitListingId,
          metode: pay.method,
          dp: pay.downPayment !== null ? Number(pay.downPayment) : null,
          tenorBulan: pay.tenorMonths,
          estimasiCicilan:
            pay.installmentEstimate !== null
              ? Number(pay.installmentEstimate)
              : null,
        })),
      },
    };
  });

  if (
    result &&
    "perumahan" in result &&
    result.perumahan &&
    result.perumahan.mapsDisembunyikan &&
    shouldNotifyMapsRequest(
      `mcp:${options?.ownerId ?? "anon"}:${result.perumahan.id}`
    )
  ) {
    await createAndPushNotifications([
      {
        type: "maps_request",
        projectId: result.perumahan.id,
        unitListingId: null,
        actorId: null,
        targetUserId: options?.ownerId ?? null,
        projectName: result.perumahan.nama,
        message: `Ada klien menanyakan lokasi Google Maps untuk ${result.perumahan.nama} melalui Agent AI. Segera kirimkan lokasinya.`,
      },
    ]);
  }

  return result;
}

export const daftarUnitInputShape = {
  project_id: z
    .string()
    .uuid("project_id harus berupa UUID yang valid.")
    .describe("UUID perumahan yang ingin dilihat daftar unitnya."),
  tipe: z
    .string()
    .trim()
    .max(60)
    .optional()
    .describe("Filter tipe rumah (contoh: 36/72)."),
  status_bangunan: z
    .enum(["siap_huni", "indent", "siap_bangun"])
    .optional()
    .describe("Filter jenis bangunan: siap_huni, indent, atau siap_bangun."),
};

export const cekStokInputShape = {
  unit_listing_id: z
    .string()
    .uuid("unit_listing_id harus berupa UUID yang valid.")
    .describe("UUID unit yang ingin dicek sisa stok terkininya."),
};

const daftarUnitInputSchema = z.object(daftarUnitInputShape);
const cekStokInputSchema = z.object(cekStokInputShape);

export async function executeDaftarUnit(
  rawInput: z.infer<typeof daftarUnitInputSchema>
) {
  const input = daftarUnitInputSchema.parse(rawInput);
  const cacheKey = `units:${input.project_id}:${(input.tipe ?? "").toLowerCase()}:${input.status_bangunan ?? ""}`;

  return getOrSetMcpCache(cacheKey, async () => {
    const [projectRow] = await db
      .select({
        id: projects.id,
        name: projects.name,
        propertyType: projects.propertyType,
        status: projects.status,
      })
      .from(projects)
      .where(eq(projects.id, input.project_id))
      .limit(1);

    if (!projectRow) {
      return {
        ditemukan: false,
        pesan: "Perumahan tidak ditemukan.",
        daftarUnit: [],
      };
    }

    const projPropType = normalizePropertyType(projectRow.propertyType);
    if (input.status_bangunan && !supportsBuildingStatus(projPropType)) {
      return {
        ditemukan: false,
        pesan: "Kategori kavling tidak memiliki filter kondisi bangunan.",
        perumahan: projectRow.name,
        daftarUnit: [],
      };
    }

    const rows = await db
      .select({
        id: unitListings.id,
        blockName: unitListings.blockName,
        typeName: unitListings.typeName,
        buildingStatus: unitListings.buildingStatus,
        unitsTotal: unitListings.unitsTotal,
        unitsAvailable: unitListings.unitsAvailable,
        unitsBooked: unitListings.unitsBooked,
        price: unitListings.price,
        rentPeriod: unitListings.rentPeriod,
        landArea: unitListings.landArea,
        buildingArea: unitListings.buildingArea,
        bedrooms: unitListings.bedrooms,
        bathrooms: unitListings.bathrooms,
      })
      .from(unitListings)
      .where(eq(unitListings.projectId, projectRow.id))
      .orderBy(asc(unitListings.blockName), asc(unitListings.typeName));

    const tipeQuery = input.tipe?.toLowerCase();
    const filtered = rows.filter((u) => {
      if (tipeQuery && !u.typeName.toLowerCase().includes(tipeQuery)) {
        return false;
      }
      if (input.status_bangunan && u.buildingStatus !== input.status_bangunan) {
        return false;
      }
      return true;
    });

    if (filtered.length === 0) {
      return {
        ditemukan: false,
        pesan: "Unit yang sesuai kriteria tidak ditemukan pada perumahan ini.",
        perumahan: projectRow.name,
        daftarUnit: [],
      };
    }

    const soldStatusLabel = getSoldVerb(projPropType).toLowerCase();

    return {
      ditemukan: true,
      perumahan: projectRow.name,
      kategori: formatPropertyType(projPropType),
      statusPerumahan: projectRow.status,
      jumlahTipe: filtered.length,
      daftarUnit: filtered.map((u) => ({
        id: u.id,
        blok: u.blockName,
        tipe: u.typeName,
        jenisBangunan: getUnitConditionBadgeLabel(projPropType, u.buildingStatus),
        stokTersedia: u.unitsAvailable,
        totalUnit: u.unitsTotal,
        status:
          u.unitsAvailable > 0
            ? "tersedia"
            : (u.unitsBooked ?? 0) > 0
              ? "dibooking"
              : soldStatusLabel,
        harga: u.price !== null ? Number(u.price) : null,
        hargaLabel: formatUnitPrice(u.price, projPropType, u.rentPeriod),
        periodeSewa:
          projPropType === "kontrakan" ? (u.rentPeriod ?? "monthly") : null,
        luasTanahM2: u.landArea,
        luasBangunanM2: u.buildingArea,
        kamarTidur: u.bedrooms,
        kamarMandi: u.bathrooms,
      })),
    };
  });
}

export async function executeCekStok(
  rawInput: z.infer<typeof cekStokInputSchema>
) {
  const input = cekStokInputSchema.parse(rawInput);

  // Query langsung tanpa cache panjang agar status ketersediaan unit selalu terkini
  const [row] = await db
    .select({
      id: unitListings.id,
      blockName: unitListings.blockName,
      typeName: unitListings.typeName,
      buildingStatus: unitListings.buildingStatus,
      unitsTotal: unitListings.unitsTotal,
      unitsAvailable: unitListings.unitsAvailable,
      unitsBooked: unitListings.unitsBooked,
      price: unitListings.price,
      rentPeriod: unitListings.rentPeriod,
      projectId: projects.id,
      projectName: projects.name,
      projectPropertyType: projects.propertyType,
      projectStatus: projects.status,
    })
    .from(unitListings)
    .innerJoin(projects, eq(unitListings.projectId, projects.id))
    .where(eq(unitListings.id, input.unit_listing_id))
    .limit(1);

  if (!row) {
    return {
      ditemukan: false,
      pesan: "Unit tidak ditemukan.",
    };
  }

  const propType = normalizePropertyType(row.projectPropertyType);
  const soldStatusLabel = getSoldVerb(propType).toLowerCase();

  return {
    ditemukan: true,
    unit: {
      id: row.id,
      projectId: row.projectId,
      perumahan: row.projectName,
      kategori: formatPropertyType(propType),
      statusPerumahan: row.projectStatus,
      blok: row.blockName,
      tipe: row.typeName,
      jenisBangunan: getUnitConditionBadgeLabel(propType, row.buildingStatus),
      sisaUnit: row.unitsAvailable,
      totalUnit: row.unitsTotal,
      status:
        row.unitsAvailable > 0
          ? "tersedia"
          : (row.unitsBooked ?? 0) > 0
            ? "dibooking"
            : soldStatusLabel,
      harga: row.price !== null ? Number(row.price) : null,
      hargaLabel: formatUnitPrice(row.price, propType, row.rentPeriod),
      periodeSewa: propType === "kontrakan" ? (row.rentPeriod ?? "monthly") : null,
    },
  };
}

export const infoPembayaranInputShape = {
  project_id: z
    .string()
    .uuid("project_id harus berupa UUID yang valid.")
    .describe("UUID perumahan yang ingin dicek metode pembayarannya."),
  unit_listing_id: z
    .string()
    .uuid("unit_listing_id harus berupa UUID yang valid.")
    .optional()
    .describe(
      "UUID unit spesifik (opsional). Jika diisi, mengembalikan opsi pembayaran unit tersebut serta opsi umum perumahan."
    ),
};

export const fotoPerumahanInputShape = {
  project_id: z
    .string()
    .uuid("project_id harus berupa UUID yang valid.")
    .optional()
    .describe("UUID perumahan yang fotonya ingin diambil."),
  unit_listing_id: z
    .string()
    .uuid("unit_listing_id harus berupa UUID yang valid.")
    .optional()
    .describe("UUID unit tertentu jika ingin mengambil foto tipe unit."),
  jumlah: z
    .number()
    .int()
    .min(1)
    .max(5)
    .optional()
    .default(1)
    .describe("Jumlah maksimal foto (1 hingga 5, default 1 foto sampul)."),
  ukuran: z
    .enum(["thumbnail", "full"])
    .optional()
    .default("thumbnail")
    .describe(
      "Ukuran gambar: thumbnail (default ~150 KB untuk chat) atau full (1200 px)."
    ),
};

const infoPembayaranInputSchema = z.object(infoPembayaranInputShape);
const fotoPerumahanInputSchema = z.object(fotoPerumahanInputShape);

export async function executeInfoPembayaran(
  rawInput: z.infer<typeof infoPembayaranInputSchema>
) {
  const input = infoPembayaranInputSchema.parse(rawInput);
  const cacheKey = `pay:${input.project_id}:${input.unit_listing_id ?? "all"}`;

  return getOrSetMcpCache(cacheKey, async () => {
    const [projectRow] = await db
      .select({
        id: projects.id,
        name: projects.name,
        paymentNotes: projects.paymentNotes,
      })
      .from(projects)
      .where(eq(projects.id, input.project_id))
      .limit(1);

    if (!projectRow) {
      return {
        ditemukan: false,
        pesan: "Perumahan tidak ditemukan.",
        pembayaran: [],
      };
    }

    const rows = await db
      .select({
        id: paymentOptions.id,
        unitListingId: paymentOptions.unitListingId,
        method: paymentOptions.method,
        downPayment: paymentOptions.downPayment,
        tenorMonths: paymentOptions.tenorMonths,
        installmentEstimate: paymentOptions.installmentEstimate,
        notes: paymentOptions.notes,
      })
      .from(paymentOptions)
      .where(eq(paymentOptions.projectId, projectRow.id));

    const filtered = input.unit_listing_id
      ? rows.filter(
          (r) =>
            r.unitListingId === input.unit_listing_id ||
            r.unitListingId === null
        )
      : rows;

    const resolvedPaymentNotes =
      projectRow.paymentNotes?.trim() ||
      filtered.find((r) => typeof r.notes === "string" && r.notes.trim() !== "")
        ?.notes ||
      null;

    if (filtered.length === 0 && !resolvedPaymentNotes) {
      return {
        ditemukan: false,
        pesan: "Informasi metode pembayaran tidak ditemukan untuk perumahan ini.",
        perumahan: projectRow.name,
        pembayaran: [],
      };
    }

    return {
      ditemukan: true,
      perumahan: projectRow.name,
      catatanPembayaran: resolvedPaymentNotes,
      pembayaran: filtered.map((pay) => ({
        id: pay.id,
        unitId: pay.unitListingId,
        cakupan: pay.unitListingId ? "khusus_unit" : "seluruh_perumahan",
        metode: pay.method,
        dp: pay.downPayment !== null ? Number(pay.downPayment) : null,
        tenorBulan: pay.tenorMonths,
        estimasiCicilan:
          pay.installmentEstimate !== null
            ? Number(pay.installmentEstimate)
            : null,
        catatan: pay.notes,
      })),
    };
  });
}

export async function executeFotoPerumahan(
  rawInput: z.infer<typeof fotoPerumahanInputSchema>
) {
  const input = fotoPerumahanInputSchema.parse(rawInput);
  if (!input.project_id && !input.unit_listing_id) {
    return {
      ditemukan: false,
      pesan: "Berikan project_id atau unit_listing_id untuk mengambil foto.",
      foto: [],
    };
  }

  const limit = Math.min(Math.max(input.jumlah ?? 1, 1), 5);
  const ukuran = input.ukuran ?? "thumbnail";
  const cacheKey = `photo:${input.project_id ?? ""}:${input.unit_listing_id ?? ""}:${limit}:${ukuran}`;

  return getOrSetMcpCache(cacheKey, async () => {
    const targetCondition = input.unit_listing_id
      ? eq(photos.unitListingId, input.unit_listing_id)
      : eq(photos.projectId, input.project_id!);

    const rows = await db
      .select({
        id: photos.id,
        url: photos.url,
        width: photos.width,
        height: photos.height,
        sortOrder: photos.sortOrder,
        isCover: photos.isCover,
      })
      .from(photos)
      .where(targetCondition)
      .orderBy(desc(photos.isCover), asc(photos.sortOrder));

    const selected = rows.slice(0, limit);
    if (selected.length === 0) {
      return {
        ditemukan: false,
        pesan: "Foto tidak ditemukan.",
        foto: [],
      };
    }

    return {
      ditemukan: true,
      jumlah: selected.length,
      ukuran,
      foto: selected.map((photo) => {
        const thumbUrl = getThumbnailUrl(photo.url);
        if (ukuran === "full") {
          return {
            id: photo.id,
            url: getFullUrl(photo.url),
            urlThumbnail: thumbUrl,
            sampul: photo.isCover,
            urutan: photo.sortOrder,
          };
        }
        return {
          id: photo.id,
          url: thumbUrl,
          sampul: photo.isCover,
          urutan: photo.sortOrder,
        };
      }),
    };
  });
}

export const REGISTERED_MCP_TOOL_NAMES = [
  "cari_perumahan",
  "detail_perumahan",
  "daftar_unit",
  "cek_stok",
  "info_pembayaran",
  "foto_perumahan",
] as const;

export function createPropertiMcpServer(options?: {
  ownerId?: string;
}): McpServer {
  const server = new McpServer({
    name: "data-properti-mcp",
    version: "1.0.0",
  });

  server.registerTool(
    "cari_perumahan",
    {
      title: "Cari Perumahan",
      description:
        "Cari properti berdasarkan kategori (perumahan/kavling/kontrakan), daerah, jenis (subsidi/komersil), tipe unit, kondisi bangunan, metode pembayaran, atau harga maksimal. Mengembalikan maksimal 5 properti aktif secara default.",
      inputSchema: cariPerumahanInputShape,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (args) => asJsonTextResult(await executeCariPerumahan(args))
  );

  server.registerTool(
    "detail_perumahan",
    {
      title: "Detail Perumahan",
      description:
        "Ambil rincian perumahan publik termasuk nama developer, daerah, tautan Google Maps, daftar tipe unit, harga, stok tersedia, metode pembayaran, dan thumbnail sampul.",
      inputSchema: detailPerumahanInputShape,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (args) =>
      asJsonTextResult(await executeDetailPerumahan(args, options))
  );

  server.registerTool(
    "daftar_unit",
    {
      title: "Daftar Unit Perumahan",
      description:
        "Menampilkan daftar blok (opsional), tipe unit, jenis bangunan, harga, dan stok tersedia pada satu perumahan.",
      inputSchema: daftarUnitInputShape,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (args) => asJsonTextResult(await executeDaftarUnit(args))
  );

  server.registerTool(
    "cek_stok",
    {
      title: "Cek Stok Unit Terkini",
      description:
        "Mengecek jumlah sisa unit tersedia, total unit, harga beserta periode sewa (untuk kontrakan), dan status tersedia/dibooking/terjual/tersewa untuk satu tipe unit tertentu secara real-time.",
      inputSchema: cekStokInputShape,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (args) => asJsonTextResult(await executeCekStok(args))
  );

  server.registerTool(
    "info_pembayaran",
    {
      title: "Informasi Metode Pembayaran",
      description:
        "Mengambil opsi pembayaran KPR, Cash, atau Tempo lengkap dengan DP, tenor bulan, dan estimasi cicilan untuk perumahan atau unit tertentu.",
      inputSchema: infoPembayaranInputShape,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (args) => asJsonTextResult(await executeInfoPembayaran(args))
  );

  server.registerTool(
    "foto_perumahan",
    {
      title: "Foto Perumahan & Unit",
      description:
        "Mengambil 1 hingga 5 URL foto terkompres Cloudinary (prioritas foto sampul). Default mengembalikan thumbnail ~150 KB (w_600) agar ringan dikirim ke chat WhatsApp.",
      inputSchema: fotoPerumahanInputShape,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (args) => asJsonTextResult(await executeFotoPerumahan(args))
  );

  return server;
}

