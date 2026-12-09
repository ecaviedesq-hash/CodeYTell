import { Suspense } from "react";
import { Dashboard } from "@/components/Dashboard";

export default function Page() {
  return (
    <Suspense fallback={<div className="text-sm text-mist">Cargando partidos…</div>}>
      <Dashboard />
    </Suspense>
  );
}
