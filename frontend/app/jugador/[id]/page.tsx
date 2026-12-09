import { Suspense } from "react";
import { PlayerView } from "@/components/PlayerView";

export default function Page() {
  return (
    <Suspense fallback={<div className="text-sm text-mist">Cargando jugador…</div>}>
      <PlayerView />
    </Suspense>
  );
}
