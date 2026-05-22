"use client";

import { Film, Heart, LogIn, SlidersHorizontal, UserPlus, UsersRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const baseNavItems = [
  { href: "/", label: "Inicio", icon: Film },
  { href: "/recommend", label: "Usuario", icon: Heart },
  { href: "/group", label: "Grupo", icon: UsersRound },
];

function openAuth(mode: "login" | "register") {
  window.dispatchEvent(new CustomEvent("cinematch:auth", { detail: { mode } }));
}

export function PrimaryNav({ hasSession }: { hasSession: boolean }) {
  const pathname = usePathname();
  const navItems = hasSession
    ? [...baseNavItems, { href: "/preferences", label: "Mi perfil", icon: SlidersHorizontal }]
    : baseNavItems;

  return (
    <nav className="nav" aria-label="Navegación principal">
      {navItems.map((item) => {
        const Icon = item.icon;
        const active = item.href === "/" ? pathname === item.href : pathname.startsWith(item.href);

        return (
          <Link key={item.href} href={item.href} className={active ? "active" : undefined} aria-current={active ? "page" : undefined}>
            <Icon size={18} />
            {item.label}
          </Link>
        );
      })}
      {!hasSession ? (
        <span className="nav-auth-actions" aria-label="Acceso">
          <button type="button" onClick={() => openAuth("login")}>
            <LogIn size={17} />
            Entrar
          </button>
          <button type="button" onClick={() => openAuth("register")}>
            <UserPlus size={17} />
            Registro
          </button>
        </span>
      ) : null}
    </nav>
  );
}
