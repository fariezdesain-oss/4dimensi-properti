import { z } from "zod";
import { getAllowedPaymentMethods } from "@/lib/property-type";

const emptyToNull = (val: unknown) => {
  if (typeof val === "string" && val.trim() === "") return null;
  return val;
};

const normalizeMultilineToNull = (val: unknown) => {
  if (typeof val !== "string") return val;
  const normalized = val.replace(/\r\n?/g, "\n");
  if (normalized.trim() === "") return null;
  return normalized;
};

const coerceOptionalInt = (val: unknown) => {
  if (val === null || val === undefined) return val;
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (trimmed === "") return null;
    return Number(trimmed);
  }
  return val;
};

const optionalAreaSpecSchema = z.preprocess(
  coerceOptionalInt,
  z
    .number({ message: "Luas harus berupa angka bulat." })
    .int("Luas harus berupa bilangan bulat.")
    .min(1, "Luas minimal 1 m².")
    .max(100_000, "Luas maksimal 100.000 m².")
    .nullable()
    .optional()
);

const optionalRoomSpecSchema = z.preprocess(
  coerceOptionalInt,
  z
    .number({ message: "Jumlah kamar harus berupa angka bulat." })
    .int("Jumlah kamar harus berupa bilangan bulat.")
    .min(0, "Jumlah kamar tidak boleh negatif.")
    .max(99, "Jumlah kamar maksimal 99.")
    .nullable()
    .optional()
);

export function isValidGoogleMapsUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    return (
      host === "maps.app.goo.gl" ||
      host === "goo.gl" ||
      host === "maps.google.com" ||
      host.endsWith(".google.com") ||
      host.endsWith(".google.co.id") ||
      host === "google.com" ||
      host === "google.co.id"
    );
  } catch {
    return false;
  }
}

export const mapsUrlSchema = z.preprocess(
  emptyToNull,
  z
    .string()
    .url("Tautan Google Maps harus berupa URL yang valid.")
    .refine(
      isValidGoogleMapsUrl,
      "Gunakan tautan resmi Google Maps (maps.app.goo.gl atau google.com/maps)."
    )
    .nullable()
    .optional()
);

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Email wajib diisi.")
    .email("Format email tidak valid."),
  password: z.string().min(1, "Password wajib diisi."),
});

export const registerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Nama lengkap minimal 2 karakter.")
      .max(100, "Nama lengkap maksimal 100 karakter."),
    email: z
      .string()
      .trim()
      .min(1, "Email wajib diisi.")
      .email("Format email tidak valid."),
    password: z
      .string()
      .min(8, "Password minimal 8 karakter.")
      .max(128, "Password maksimal 128 karakter."),
    confirmPassword: z.string().min(1, "Konfirmasi password wajib diisi."),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Konfirmasi password tidak cocok.",
    path: ["confirmPassword"],
  });

export const forgotPasswordSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Email wajib diisi.")
    .email("Format email tidak valid."),
});

export const resetPasswordSchema = z
  .object({
    newPassword: z
      .string()
      .min(8, "Password baru minimal 8 karakter.")
      .max(128, "Password baru maksimal 128 karakter."),
    confirmPassword: z.string().min(1, "Konfirmasi password baru wajib diisi."),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Konfirmasi password baru tidak cocok.",
    path: ["confirmPassword"],
  });

export const developerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama developer wajib diisi (minimal 2 karakter).")
    .max(150, "Nama developer maksimal 150 karakter."),
  contactName: z.preprocess(
    emptyToNull,
    z.string().trim().max(120, "Nama kontak maksimal 120 karakter.").nullable().optional()
  ),
  phone: z.preprocess(
    emptyToNull,
    z.string().trim().max(40, "Nomor telepon maksimal 40 karakter.").nullable().optional()
  ),
  notes: z.preprocess(
    emptyToNull,
    z.string().trim().max(1000, "Catatan maksimal 1000 karakter.").nullable().optional()
  ),
});

export const projectSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama properti wajib diisi (minimal 2 karakter).")
    .max(160, "Nama properti maksimal 160 karakter."),
  developerId: z.preprocess(
    emptyToNull,
    z.string().uuid("ID developer tidak valid.").nullable().optional()
  ),
  area: z
    .string()
    .trim()
    .min(2, "Daerah atau kecamatan wajib diisi.")
    .max(120, "Daerah maksimal 120 karakter."),
  address: z.preprocess(
    emptyToNull,
    z.string().trim().max(400, "Alamat maksimal 400 karakter.").nullable().optional()
  ),
  mapsUrl: mapsUrlSchema,
  hideMaps: z.boolean().optional(),
  propertyType: z
    .enum(["perumahan", "kavling", "kontrakan"], {
      message: "Kategori properti harus Perumahan, Kavling, atau Kontrakan.",
    })
    .optional()
    .default("perumahan"),
  housingType: z
    .enum(["subsidi", "komersil", "campuran"], {
      message: "Jenis perumahan harus Subsidi, Komersil, atau Komersil & Subsidi.",
    })
    .optional()
    .default("komersil"),
  status: z.enum(["active", "sold_out"]).optional().default("active"),
  description: z.preprocess(
    normalizeMultilineToNull,
    z
      .string()
      .max(5000, "Deskripsi maksimal 5000 karakter.")
      .nullable()
      .optional()
  ),
});

const preprocessMoney = (val: unknown): unknown => {
  if (val === "" || val === null || val === undefined) return null;
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (trimmed === "") return null;
    if (/^\d{1,3}(\.\d{3})+$/.test(trimmed)) {
      return trimmed.replace(/\./g, "");
    }
    return trimmed;
  }
  return val;
};

export const unitListingSchema = z
  .object({
    blockName: z.preprocess(
      emptyToNull,
      z.string().trim().max(60, "Nama blok maksimal 60 karakter.").nullable().optional()
    ),
    unitCode: z.preprocess(
      emptyToNull,
      z
        .string()
        .trim()
        .max(40, "Nomor/kode unit maksimal 40 karakter.")
        .nullable()
        .optional()
    ),
    typeName: z
      .string()
      .trim()
      .min(1, "Tipe unit wajib diisi (contoh: 36/72).")
      .max(60, "Tipe unit maksimal 60 karakter."),
    buildingStatus: z
      .enum(["siap_huni", "indent", "siap_bangun"], {
        message: "Jenis bangunan harus siap_huni, indent, atau siap_bangun.",
      })
      .optional(),
    rentPeriod: z
      .enum(["monthly", "yearly"], {
        message: "Periode sewa harus Bulanan atau Tahunan.",
      })
      .nullable()
      .optional(),
    unitsTotal: z.coerce
      .number()
      .int("Jumlah total unit harus bilangan bulat.")
      .min(0, "Jumlah total unit tidak boleh negatif.")
      .max(2_147_483_647, "Jumlah total unit melebihi batas maksimum.")
      .default(1),
    unitsAvailable: z.coerce
      .number()
      .int("Stok tersedia harus bilangan bulat.")
      .min(0, "Stok tersedia tidak boleh negatif.")
      .max(2_147_483_647, "Stok tersedia melebihi batas maksimum.")
      .default(1),
    price: z.preprocess(
      preprocessMoney,
      z.coerce
        .number()
        .int("Harga harus berupa bilangan bulat.")
        .nonnegative("Harga tidak boleh negatif.")
        .max(999_999_999_999_999, "Harga melebihi batas maksimum.")
        .nullable()
        .optional()
    ),
    landArea: optionalAreaSpecSchema,
    buildingArea: optionalAreaSpecSchema,
    bedrooms: optionalRoomSpecSchema,
    bathrooms: optionalRoomSpecSchema,
    notes: z.preprocess(
      normalizeMultilineToNull,
      z.string().max(1000, "Catatan unit maksimal 1000 karakter.").nullable().optional()
    ),
    photo: z
      .object({
        cloudinaryPublicId: z.string().min(1),
        url: z
          .string()
          .url()
          .refine((u) => u.startsWith("https://"), "URL foto wajib menggunakan HTTPS."),
        width: z.number().int().positive().nullable().optional(),
        height: z.number().int().positive().nullable().optional(),
        isWatermarked: z.boolean().optional(),
      })
      .nullable()
      .optional(),
    photoAssetIds: z
      .array(z.string().uuid("ID aset foto tidak valid."))
      .max(20, "Maksimal 20 foto per unit.")
      .optional(),
    floorPlanAssetIds: z
      .array(z.string().uuid("ID aset denah tidak valid."))
      .max(20, "Maksimal 20 denah per unit.")
      .optional(),
  })
  .refine((data) => data.unitsAvailable <= data.unitsTotal, {
    message: "Stok tersedia tidak boleh melebihi jumlah total unit.",
    path: ["unitsAvailable"],
  });

export const projectUnitAssetCreateSchema = z.object({
  kind: z.enum(["unit_photo", "floor_plan"], {
    message: "Jenis aset harus unit_photo atau floor_plan.",
  }),
  label: z.preprocess(
    emptyToNull,
    z.string().trim().max(100, "Label aset maksimal 100 karakter.").nullable().optional()
  ),
  cloudinaryPublicId: z.string().min(1, "Public ID aset wajib diisi."),
  url: z
    .string()
    .url("URL aset tidak valid.")
    .refine((u) => u.startsWith("https://"), "URL aset wajib menggunakan HTTPS."),
  width: z.number().int().positive().nullable().optional(),
  height: z.number().int().positive().nullable().optional(),
  isWatermarked: z.boolean().optional(),
});

export const batchUnitItemSchema = z.object({
  blockName: z.preprocess(
    emptyToNull,
    z.string().trim().max(60, "Nama blok maksimal 60 karakter.").nullable().optional()
  ),
  unitCode: z.preprocess(
    emptyToNull,
    z
      .string()
      .trim()
      .max(40, "Nomor/kode unit maksimal 40 karakter.")
      .nullable()
      .optional()
  ),
  typeName: z
    .string()
    .trim()
    .min(1, "Tipe unit wajib diisi (contoh: 36/72).")
    .max(60, "Tipe unit maksimal 60 karakter."),
  buildingStatus: z
    .enum(["siap_huni", "indent", "siap_bangun"], {
      message: "Jenis bangunan harus siap_huni, indent, atau siap_bangun.",
    })
    .optional(),
  rentPeriod: z
    .enum(["monthly", "yearly"], {
      message: "Periode sewa harus Bulanan atau Tahunan.",
    })
    .nullable()
    .optional(),
  price: z.preprocess(
    preprocessMoney,
    z.coerce
      .number()
      .int("Harga harus berupa bilangan bulat.")
      .nonnegative("Harga tidak boleh negatif.")
      .max(999_999_999_999_999, "Harga melebihi batas maksimum.")
      .nullable()
      .optional()
  ),
  landArea: optionalAreaSpecSchema,
  buildingArea: optionalAreaSpecSchema,
  bedrooms: optionalRoomSpecSchema,
  bathrooms: optionalRoomSpecSchema,
  notes: z.preprocess(
    normalizeMultilineToNull,
    z.string().max(1000, "Catatan unit maksimal 1000 karakter.").nullable().optional()
  ),
  photoAssetIds: z
    .array(z.string().uuid("ID aset foto tidak valid."))
    .max(20, "Maksimal 20 foto per unit.")
    .optional()
    .default([]),
  floorPlanAssetIds: z
    .array(z.string().uuid("ID aset denah tidak valid."))
    .max(20, "Maksimal 20 denah per unit.")
    .optional()
    .default([]),
});

export const batchCreateUnitsSchema = z.object({
  allowExistingBlock: z.boolean().optional().default(false),
  units: z
    .array(batchUnitItemSchema)
    .min(1, "Tambahkan minimal 1 unit sebelum menyimpan.")
    .max(100, "Maksimal 100 unit dalam 1 kali simpan."),
});

export const paymentOptionSchema = z.object({
  unitListingId: z.preprocess(
    emptyToNull,
    z.string().uuid("ID unit tidak valid.").nullable().optional()
  ),
  unitIndex: z.number().int().nonnegative().nullable().optional(),
  method: z.enum(["kpr", "cash", "tempo"], {
    message: "Metode pembayaran harus KPR, Cash, atau Tempo.",
  }),
  downPayment: z.preprocess(
    preprocessMoney,
    z.coerce
      .number()
      .int("DP harus berupa bilangan bulat.")
      .nonnegative("DP tidak boleh negatif.")
      .max(999_999_999_999_999, "DP melebihi batas maksimum.")
      .nullable()
      .optional()
  ),
  tenorMonths: z.preprocess(
    (val) => (val === "" || val === null || val === undefined ? null : val),
    z.coerce
      .number()
      .int("Tenor harus bilangan bulat (bulan).")
      .positive("Tenor minimal 1 bulan.")
      .max(2_147_483_647, "Tenor melebihi batas maksimum.")
      .nullable()
      .optional()
  ),
  installmentEstimate: z.preprocess(
    preprocessMoney,
    z.coerce
      .number()
      .int("Estimasi cicilan harus berupa bilangan bulat.")
      .nonnegative("Estimasi cicilan tidak boleh negatif.")
      .max(999_999_999_999_999, "Estimasi cicilan melebihi batas maksimum.")
      .nullable()
      .optional()
  ),
  notes: z.preprocess(
    emptyToNull,
    z.string().trim().max(600, "Catatan pembayaran maksimal 600 karakter.").nullable().optional()
  ),
});

const basePhotoObjectSchema = z.object({
  projectId: z.string().uuid().nullable().optional(),
  unitListingId: z.string().uuid().nullable().optional(),
  cloudinaryPublicId: z.string().min(1, "Public ID foto wajib diisi."),
  url: z
    .string()
    .url("URL foto tidak valid.")
    .refine((u) => u.startsWith("https://"), "URL foto wajib menggunakan HTTPS."),
  width: z.number().int().positive().nullable().optional(),
  height: z.number().int().positive().nullable().optional(),
  sortOrder: z.number().int().nonnegative().optional().default(0),
  isCover: z.boolean().optional().default(false),
  isWatermarked: z.boolean().optional(),
});

export const photoInputSchema = basePhotoObjectSchema.refine(
  (d) => Boolean(d.projectId || d.unitListingId),
  {
    message: "Foto harus terhubung ke perumahan atau unit.",
  }
);

export const paymentMethodsArraySchema = z
  .array(
    z.enum(["kpr", "cash", "tempo"], {
      message: "Metode pembayaran harus KPR, Cash, atau Tempo.",
    })
  )
  .max(3, "Maksimal 3 keterangan metode pembayaran.")
  .optional();

export const paymentNotesSchema = z.preprocess(
  emptyToNull,
  z
    .string()
    .trim()
    .max(600, "Catatan metode pembayaran maksimal 600 karakter.")
    .nullable()
    .optional()
);

export const coverPhotoPayloadSchema = basePhotoObjectSchema
  .omit({ projectId: true, unitListingId: true })
  .nullable()
  .optional();

export const siteplanPayloadSchema = z
  .object({
    cloudinaryPublicId: z.string().min(1, "Public ID siteplan wajib diisi."),
    url: z
      .string()
      .url("URL siteplan tidak valid.")
      .refine((u) => u.startsWith("https://"), "URL siteplan wajib menggunakan HTTPS."),
    isWatermarked: z.boolean().optional(),
  })
  .nullable()
  .optional();

export const createProjectSchema = projectSchema.extend({
  coverPhoto: coverPhotoPayloadSchema,
  siteplan: siteplanPayloadSchema,
  paymentMethods: paymentMethodsArraySchema,
  paymentNotes: paymentNotesSchema,
});

export const updateProjectSchema = projectSchema.partial().extend({
  propertyType: z
    .enum(["perumahan", "kavling", "kontrakan"], {
      message: "Kategori properti harus Perumahan, Kavling, atau Kontrakan.",
    })
    .optional(),
  housingType: z
    .enum(["subsidi", "komersil", "campuran"], {
      message: "Jenis perumahan harus Subsidi, Komersil, atau Komersil & Subsidi.",
    })
    .optional(),
  status: z.enum(["active", "sold_out"]).optional(),
  siteplan: siteplanPayloadSchema,
  removeSiteplan: z.boolean().optional(),
  paymentMethods: paymentMethodsArraySchema,
  paymentNotes: paymentNotesSchema,
});

export const wizardSubmitSchema = z
  .object({
    project: projectSchema,
    units: z
      .array(unitListingSchema)
      .min(1, "Tambahkan minimal 1 tipe unit sebelum menyimpan."),
    payments: z.array(paymentOptionSchema),
    coverPhoto: basePhotoObjectSchema
      .omit({ projectId: true, unitListingId: true })
      .nullable()
      .optional(),
  })
  .superRefine((data, ctx) => {
    const allowed = getAllowedPaymentMethods(
      data.project.propertyType ?? "perumahan"
    );
    if (allowed.length > 0 && data.payments.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["payments"],
        message: "Pilih minimal 1 metode pembayaran.",
      });
      return;
    }
    data.payments.forEach((payment, idx) => {
      if (!allowed.includes(payment.method)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["payments", idx, "method"],
          message: "Metode pembayaran tidak tersedia untuk kategori properti ini.",
        });
      }
    });
  });

export const lowStockThresholdSchema = z.object({
  lowStockThreshold: z.coerce
    .number()
    .int("Ambang stok harus bilangan bulat.")
    .min(1, "Ambang stok minimal 1 unit.")
    .max(100, "Ambang stok maksimal 100 unit."),
});

export const profileUpdateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama wajib diisi minimal 2 karakter.")
    .max(80, "Nama maksimal 80 karakter."),
  phone: z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? null : v),
    z
      .string()
      .trim()
      .max(40, "Nomor kontak maksimal 40 karakter.")
      .nullable()
      .optional()
  ),
  image: z.preprocess(
    emptyToNull,
    z
      .string()
      .trim()
      .max(500, "URL foto profil maksimal 500 karakter.")
      .refine((val) => {
        try {
          const parsed = new URL(val);
          return parsed.protocol === "https:";
        } catch {
          return false;
        }
      }, "URL foto profil harus berupa tautan HTTPS yang valid.")
      .nullable()
      .optional()
  ),
});
