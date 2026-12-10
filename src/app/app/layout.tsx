import { Suspense } from "react";
import Link from "next/link";
import { LogOut } from "lucide-react";
import { requireCtx } from "@/server/auth/next";
import { unreadCount } from "@/server/notifications";
import { db } from "@/server/db";
import { Sidebar } from "./sidebar";
import { visibleNav } from "./nav";
import { logoutAction } from "../(auth)/actions";
import { Skeleton } from "@/components/ui/kit";

export const metadata = { title: { default: "ERP", template: "%s · CAREMO ERP" }, robots: { index: false } };

async function Shell({ children }: { children: React.ReactNode }) {
  const ctx = await requireCtx();
  const [unread, branches] = await Promise.all([
    unreadCount(ctx.userId),
    ctx.allBranches ? Promise.resolve(null) : db.branch.findMany({ where: { id: { in: ctx.branchIds } }, select: { name: true } }),
  ]);
  const roleNames = await db.role.findMany({ where: { key: { in: ctx.roles } }, select: { name: true } });
  return (
    <div className="min-h-screen">
      <Sidebar groups={visibleNav(ctx.permissions)} unread={unread} />
      <div className="lg:pl-60">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-end gap-4 border-b border-steel-200 bg-white/90 px-4 backdrop-blur lg:px-8">
          <span className="hidden text-[12.5px] text-muted sm:inline">
            {branches ? branches.map((b) => b.name).join(", ") || "Sin sucursal asignada" : "Todas las sucursales"}
          </span>
          <Link href="/app/perfil" className="flex items-center gap-2.5 rounded-[6px] px-2 py-1 hover:bg-steel-100">
            <span className="grid size-8 place-items-center rounded-full bg-brand-50 text-[12.5px] font-bold text-brand-700">
              {ctx.name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase()}
            </span>
            <span className="hidden leading-tight sm:block">
              <span className="block text-[13px] font-semibold">{ctx.name}</span>
              <span className="block text-[11.5px] text-muted">{roleNames.map((r) => r.name).join(", ")}</span>
            </span>
          </Link>
          <form action={logoutAction}>
            <button className="btn btn-ghost btn-sm" aria-label="Cerrar sesión" title="Cerrar sesión">
              <LogOut size={16} />
            </button>
          </form>
        </header>
        <main className="mx-auto max-w-[1400px] px-4 py-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="p-8 lg:pl-68"><Skeleton /></div>}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}
