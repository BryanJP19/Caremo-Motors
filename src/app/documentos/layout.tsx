import { Suspense } from "react";

export const metadata = { robots: { index: false } };

/** Documentos imprimibles: sin la interfaz del ERP. Cada página valida sesión y permisos. */
export default function DocumentsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-steel-100 py-8 print:bg-white print:py-0">
      <Suspense fallback={<p className="text-center text-muted">Cargando documento…</p>}>{children}</Suspense>
    </div>
  );
}
