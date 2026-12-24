import { DriftGradient } from "@/components/common/DriftGradient";
import { MeshBackground } from "@/components/common/MeshBackground";

export function PageBackground() {
  return (
    <>
      <div className="pointer-events-none fixed inset-0 -z-30 bg-background" aria-hidden />
      <div className="pointer-events-none fixed inset-0 -z-20" aria-hidden>
        <DriftGradient />
      </div>
      <div className="pointer-events-none fixed inset-0 -z-10" aria-hidden>
        <MeshBackground />
      </div>
    </>
  );
}
