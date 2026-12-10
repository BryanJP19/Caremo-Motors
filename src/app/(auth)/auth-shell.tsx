import Link from "next/link";

export function AuthShell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <div className="relative hidden overflow-hidden bg-ink p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <Link href="/" className="wide text-[15px] font-extrabold">CAREMO MOTORS</Link>
        <div>
          <p className="wide max-w-md text-[40px] font-bold leading-[1.05]">Todo el dealer en un solo tablero.</p>
          <p className="mt-4 max-w-sm text-[14.5px] text-steel">Inventario, clientes, ventas y finanzas conectados. Cada vehículo con su expediente y cada peso con su trazabilidad.</p>
        </div>
        <div className="flex gap-1" aria-hidden>
          <span className="h-1 w-16 bg-brand" />
          <span className="h-1 w-6 bg-signal" />
        </div>
      </div>
      <div className="flex items-center justify-center bg-white px-6 py-12">
        <div className="w-full max-w-sm">
          <p className="wide mb-8 text-[15px] font-extrabold lg:hidden">CAREMO MOTORS</p>
          <h1 className="wide text-[24px] font-bold">{title}</h1>
          <div className="mt-6">{children}</div>
        </div>
      </div>
    </div>
  );
}
