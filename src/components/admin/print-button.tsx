"use client";

import { useEffect } from "react";
import { Printer } from "lucide-react";

/** Opens the browser print dialog (where staff can print or choose "Save as PDF"). With autoPrint it opens once on load. */
export function PrintButton({ autoPrint = false }: { autoPrint?: boolean }) {
  useEffect(() => {
    if (!autoPrint) return;
    const t = setTimeout(() => window.print(), 400);
    return () => clearTimeout(t);
  }, [autoPrint]);

  return (
    <button type="button" onClick={() => window.print()} className="btn btn-gold">
      <Printer className="h-4 w-4" /> Print
    </button>
  );
}
