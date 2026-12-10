"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  ArrowLeftRight, BadgeDollarSign, BarChart3, Bell, Building2, Calendar, Car, Coins, FileMinus, FileText, Gauge, HandCoins, IdCard,
  Kanban, Landmark, ListChecks, Megaphone, Menu, Package, Percent, Receipt, Scroll, Settings, Shield, Truck, UserCog, UserPlus, Users,
  Wallet, Wrench, X, Zap, type LucideIcon,
} from "lucide-react";
import type { NavGroup } from "./nav";

const ICONS: Record<string, LucideIcon> = {
  gauge: Gauge, "list-checks": ListChecks, bell: Bell, kanban: Kanban, "user-plus": UserPlus, users: Users, "badge-dollar": BadgeDollarSign,
  "file-text": FileText, calendar: Calendar, car: Car, package: Package, truck: Truck, wrench: Wrench, building: Building2, wallet: Wallet,
  landmark: Landmark, "arrow-left-right": ArrowLeftRight, receipt: Receipt, "hand-coins": HandCoins, "file-minus": FileMinus, percent: Percent,
  coins: Coins, "id-card": IdCard, megaphone: Megaphone, "bar-chart": BarChart3, zap: Zap, "user-cog": UserCog, shield: Shield, scroll: Scroll,
  settings: Settings,
};

function isActive(pathname: string, href: string, all: string[]) {
  if (href === "/app") return pathname === "/app";
  if (!(pathname === href || pathname.startsWith(href + "/"))) return false;
  // Si otro ítem es un prefijo más largo que también coincide, ese gana.
  return !all.some((h) => h !== href && h.startsWith(href) && (pathname === h || pathname.startsWith(h + "/")));
}

export function Sidebar({ groups, unread }: { groups: NavGroup[]; unread: number }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const all = groups.flatMap((g) => g.items.map((i) => i.href));

  const nav = (
    <nav aria-label="Principal" className="flex-1 overflow-y-auto px-3 pb-6">
      {groups.map((g) => (
        <div key={g.label} className="mt-5 first:mt-2">
          <p className="px-2 pb-1.5 text-[11.5px] font-semibold text-steel/70">{g.label}</p>
          <ul className="space-y-px">
            {g.items.map((i) => {
              const Icon = ICONS[i.icon] ?? Gauge;
              const active = isActive(pathname, i.href, all);
              return (
                <li key={i.href}>
                  <Link
                    href={i.href}
                    onClick={() => setOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={`group flex items-center gap-2.5 rounded-[6px] px-2 py-[7px] text-[13.5px] ${active ? "bg-white/[0.09] font-semibold text-white" : "text-steel hover:bg-white/[0.05] hover:text-white"}`}
                  >
                    <Icon size={16} strokeWidth={active ? 2.2 : 1.8} className={active ? "text-[#6aa9e3]" : "text-steel/80 group-hover:text-steel"} aria-hidden />
                    <span className="flex-1">{i.label}</span>
                    {i.href === "/app/notificaciones" && unread > 0 && (
                      <span className="figure rounded-[4px] bg-signal px-1.5 text-[11px] font-bold text-white">{unread > 99 ? "99+" : unread}</span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  const brand = (
    <Link href="/app" className="flex items-center gap-2.5 px-5 py-4">
      <span className="grid size-8 place-items-center rounded-[6px] bg-brand">
        <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
          <path d="M4 15.5 7 9h10l3 6.5M4 15.5h16M4 15.5V18h3v-2.5M17 15.5V18h3v-2.5" fill="none" stroke="white" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M9.5 9 11 6h2l1.5 3" fill="none" stroke="#E31B35" strokeWidth="1.8" strokeLinejoin="round" />
        </svg>
      </span>
      <span className="leading-none">
        <span className="wide block text-[14.5px] font-extrabold tracking-tight text-white">CAREMO</span>
        <span className="block text-[11px] font-medium text-steel">Motors ERP</span>
      </span>
    </Link>
  );

  return (
    <>
      <button type="button" className="btn btn-ghost fixed left-3 top-3 z-40 lg:hidden" onClick={() => setOpen(true)} aria-label="Abrir menú">
        <Menu size={18} />
      </button>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col bg-ink lg:flex">{brand}{nav}</aside>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menú">
          <button type="button" className="absolute inset-0 bg-ink/50" aria-label="Cerrar menú" onClick={() => setOpen(false)} />
          <aside className="relative flex h-full w-64 flex-col bg-ink">
            <div className="flex items-center justify-between pr-3">
              {brand}
              <button type="button" className="text-steel hover:text-white" onClick={() => setOpen(false)} aria-label="Cerrar menú"><X size={18} /></button>
            </div>
            {nav}
          </aside>
        </div>
      )}
    </>
  );
}
