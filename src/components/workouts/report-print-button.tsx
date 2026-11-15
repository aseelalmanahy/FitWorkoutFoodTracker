"use client";

import { useEffect } from "react";

/** CR-0027: Save as PDF with the browser's print, as the data report does; print styles show only the report, light. */
export function ReportPrintButton() {
  useEffect(() => {
    document.body.classList.add("printing-program-report");
    return () => document.body.classList.remove("printing-program-report");
  }, []);
  return (
    <button type="button" onClick={() => window.print()} data-testid="program-report-print"
      className="min-h-13 w-full rounded-2xl bg-accent px-4 text-base font-bold text-accent-fg">Save as PDF</button>
  );
}
