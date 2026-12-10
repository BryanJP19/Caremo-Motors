import { Suspense, type ReactNode } from "react";
import { Skeleton } from "./kit";

/**
 * Envuelve una página del ERP en su propio <Suspense>. Las páginas dependen de la sesión
 * (cookies + base de datos); al navegar entre ellas el límite del layout no se vuelve a
 * mostrar, así que cada página necesita el suyo para que la navegación pinte al instante.
 */
export function erpPage<P extends object>(Content: (props: P) => Promise<ReactNode>) {
  function Page(props: P) {
    return (
      <Suspense fallback={<Skeleton />}>
        <Content {...props} />
      </Suspense>
    );
  }
  return Page;
}
