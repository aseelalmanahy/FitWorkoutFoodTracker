"use client";

import { useRouter } from "next/navigation";
import { Card } from "@/components/ui";
import { setPendingPlanFile } from "@/lib/client/pending-plan-file";
import { PLAN_FILE_ACCEPT } from "./plan-import";

/** CR-0029: "Import from a file" opens the file chooser itself; the chosen file is read on the import screen. */
export function ImportFileCard() {
  const router = useRouter();
  return (
    <label className="block cursor-pointer" data-testid="new-program-import">
      <Card className="p-4 hover:bg-surface-2 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring">
        <p className="font-semibold text-accent-ink">Import from a file</p>
        <p className="mt-1 text-sm text-muted">A PDF, photo or screenshot, or a CSV, TXT, Word or Excel file. You check every exercise first; if it can&apos;t be read, you can enter it by hand.</p>
      </Card>
      <input type="file" accept={PLAN_FILE_ACCEPT} className="sr-only" aria-label="Import a plan from a file" data-testid="new-program-import-file"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          setPendingPlanFile(f);
          router.push("/workouts/import");
        }} />
    </label>
  );
}
