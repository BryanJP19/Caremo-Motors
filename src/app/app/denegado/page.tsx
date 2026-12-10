import Link from "next/link";
import { Empty } from "@/components/ui/kit";

export default function Denied() {
  return (
    <div className="panel mt-10">
      <Empty title="No tienes acceso a esta sección" action={<Link className="btn btn-secondary" href="/app">Volver al inicio</Link>}>
        Tu rol no incluye el permiso necesario. Si lo necesitas para tu trabajo, pídelo al administrador del sistema.
      </Empty>
    </div>
  );
}
