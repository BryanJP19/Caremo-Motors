import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";

function Loading() {
  return (
    <div className="mx-auto max-w-6xl px-5 py-16" aria-busy="true">
      <div className="h-8 w-64 animate-pulse rounded bg-steel-200" />
      <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => <div key={i} className="aspect-[4/3] animate-pulse rounded-[var(--radius-panel)] bg-steel-200" />)}
      </div>
    </div>
  );
}

/**
 * Páginas públicas: leen el inventario en cada petición (lo que se publica en el ERP
 * aparece al instante) y muestran su propio estado de carga.
 */
export function publicPage<P extends object>(Content: (props: P) => Promise<ReactNode>) {
  async function Dynamic(props: P) {
    await connection();
    return Content(props);
  }
  function Page(props: P) {
    return (
      <Suspense fallback={<Loading />}>
        <Dynamic {...props} />
      </Suspense>
    );
  }
  return Page;
}
