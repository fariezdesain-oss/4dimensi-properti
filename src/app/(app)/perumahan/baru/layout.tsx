import type { ReactNode } from "react";
import { WizardDraftProvider } from "@/components/wizard/WizardContext";

export default function WizardLayout({ children }: { children: ReactNode }) {
  return <WizardDraftProvider>{children}</WizardDraftProvider>;
}

