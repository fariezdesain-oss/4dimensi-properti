"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

export interface WizardUnitDraft {
  localId: string;
  blockName: string;
  typeName: string;
  buildingStatus: "siap_huni" | "indent" | "siap_bangun";
  unitsTotal: number;
  unitsAvailable: number;
  price: string;
  notes: string;
  photoPreviewUrl?: string | null;
  photo?: WizardCoverPhotoDraft | null;
}

export interface WizardPaymentDraft {
  localId: string;
  method: "kpr" | "cash" | "tempo";
  enabled: boolean;
  unitIndex: number | null; // null = berlaku seluruh perumahan
  downPayment: string;
  tenorMonths: string;
  installmentEstimate: string;
  notes: string;
}

export interface WizardCoverPhotoDraft {
  cloudinaryPublicId: string;
  url: string;
  width?: number | null;
  height?: number | null;
  previewUrl?: string | null;
}

export interface WizardDraftState {
  name: string;
  developerId: string;
  developerName: string;
  area: string;
  address: string;
  mapsUrl: string;
  housingType: "subsidi" | "komersil";
  description: string;
  coverPhoto: WizardCoverPhotoDraft | null;
  units: WizardUnitDraft[];
  payments: WizardPaymentDraft[];
}

const DEFAULT_DRAFT: WizardDraftState = {
  name: "",
  developerId: "",
  developerName: "",
  area: "",
  address: "",
  mapsUrl: "",
  housingType: "subsidi",
  description: "",
  coverPhoto: null,
  units: [],
  payments: [
    {
      localId: "pay-kpr",
      method: "kpr",
      enabled: true,
      unitIndex: null,
      downPayment: "",
      tenorMonths: "180",
      installmentEstimate: "",
      notes: "",
    },
    {
      localId: "pay-cash",
      method: "cash",
      enabled: false,
      unitIndex: null,
      downPayment: "",
      tenorMonths: "",
      installmentEstimate: "",
      notes: "",
    },
    {
      localId: "pay-tempo",
      method: "tempo",
      enabled: false,
      unitIndex: null,
      downPayment: "",
      tenorMonths: "12",
      installmentEstimate: "",
      notes: "",
    },
  ],
};

const STORAGE_KEY = "data-properti-wizard-draft-v1";

interface WizardContextValue {
  draft: WizardDraftState;
  hydrated: boolean;
  updateStep1: (patch: Partial<WizardDraftState>) => void;
  setUnits: (units: WizardUnitDraft[]) => void;
  setPayments: (payments: WizardPaymentDraft[]) => void;
  resetDraft: () => void;
}

const WizardContext = createContext<WizardContextValue | null>(null);

export function WizardDraftProvider({ children }: { children: ReactNode }) {
  const [draft, setDraft] = useState<WizardDraftState>(DEFAULT_DRAFT);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const saved = window.sessionStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved) as Partial<WizardDraftState>;
          setDraft((prev) => ({ ...prev, ...parsed }));
        }
      } catch {
        // Abaikan storage yang tidak terbaca
      } finally {
        setHydrated(true);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
    } catch {
      // Abaikan bila quota penuh
    }
  }, [draft, hydrated]);

  const updateStep1 = useCallback((patch: Partial<WizardDraftState>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
  }, []);

  const setUnits = useCallback((units: WizardUnitDraft[]) => {
    setDraft((prev) => ({ ...prev, units }));
  }, []);

  const setPayments = useCallback((payments: WizardPaymentDraft[]) => {
    setDraft((prev) => ({ ...prev, payments }));
  }, []);

  const resetDraft = useCallback(() => {
    setDraft(DEFAULT_DRAFT);
    try {
      window.sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // Abaikan
    }
  }, []);

  return (
    <WizardContext.Provider
      value={{ draft, hydrated, updateStep1, setUnits, setPayments, resetDraft }}
    >
      {children}
    </WizardContext.Provider>
  );
}

export function useWizardDraft() {
  const ctx = useContext(WizardContext);
  if (!ctx) {
    throw new Error(
      "useWizardDraft harus dipakai di dalam WizardDraftProvider."
    );
  }
  return ctx;
}

