"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

const INSTAGRAM = "https://www.instagram.com/fastprintgraficas/";
const INSTAGRAM_3D = "https://www.instagram.com/fastprint_3d/";

const LINKS = [
  { href: "/", label: "Semáforo de pedidos" },
  { href: "/calendario", label: "Calendario" },
  { href: "/simulador", label: "Simulador" },
  { href: "/calculador", label: "Calculador de costos" },
  { href: "/configuracion", label: "Configuración" },
];

export function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand-block">
          <Link href="/" className="brand">
            <img
              className="brand-logo"
              src="/fastprint-logo.jpg"
              alt="Logo de Fast Print Gráficas"
              width={48}
              height={48}
            />
            <span className="brand-copy">
              <strong>FAST PRINT GRÁFICAS</strong>
              <span>Calcos · Vinilos · 3D · Sublimación · Estampados · Lonas</span>
            </span>
          </Link>
          <div className="social-links">
            <a className="instagram" href={INSTAGRAM} target="_blank" rel="noreferrer">
              @fastprintgraficas
            </a>
            <a className="instagram" href={INSTAGRAM_3D} target="_blank" rel="noreferrer">
              @fastprint_3d
            </a>
          </div>
        </div>
        <nav className="nav">
          {LINKS.map((link) => {
            const active = link.href === "/" ? pathname === "/" : pathname.startsWith(link.href);
            return (
              <Link key={link.href} href={link.href} className={active ? "active" : ""}>
                {link.label}
                {link.href === "/calculador" ? <span className="soon">Próximamente</span> : null}
              </Link>
            );
          })}
        </nav>
      </header>
      <main className="page">{children}</main>
      <footer className="footer">
        <span>FAST PRINT GRÁFICAS</span>
        <div className="social-links">
          <a href={INSTAGRAM} target="_blank" rel="noreferrer">
            Instagram @fastprintgraficas
          </a>
          <a href={INSTAGRAM_3D} target="_blank" rel="noreferrer">
            Impresión 3D @fastprint_3d
          </a>
        </div>
      </footer>
      {pathname.startsWith("/chats") ? null : (
        <Link href="/chats" className="chat-fab" aria-label="Abrir chats de WhatsApp">
          <svg viewBox="0 0 32 32" aria-hidden="true">
            <path
              fill="currentColor"
              d="M16.01 3C9.39 3 4 8.28 4 14.78c0 2.08.56 4.1 1.62 5.88L4 29l8.55-1.58A12.2 12.2 0 0 0 16 26.56C22.62 26.56 28 21.28 28 14.78 28 8.28 22.62 3 16.01 3zm0 21.7c-1.2 0-2.38-.3-3.42-.88l-.24-.14-5.07.94.96-4.86-.16-.25a9.5 9.5 0 0 1-1.5-5.13c0-5.28 4.4-9.57 9.43-9.57 5.02 0 9.42 4.29 9.42 9.57 0 5.27-4.4 9.32-9.42 9.32zm5.17-7.16c-.28-.14-1.67-.82-1.93-.91-.26-.1-.45-.14-.64.14-.19.28-.73.91-.9 1.1-.16.19-.33.21-.61.07-.28-.14-1.19-.43-2.27-1.38-.84-.74-1.4-1.65-1.57-1.93-.16-.28-.02-.43.12-.57.13-.13.28-.33.42-.5.14-.16.19-.28.28-.47.1-.19.05-.35-.02-.5-.07-.14-.64-1.52-.87-2.08-.23-.55-.46-.47-.64-.48h-.54c-.19 0-.5.07-.76.35-.26.28-1 1-.97 2.43.02 1.43 1.03 2.81 1.17 3 .14.19 2.02 3.2 4.98 4.36 1.86.73 2.3.63 3.14.53.5-.06 1.67-.68 1.9-1.33.24-.66.24-1.22.17-1.33-.07-.12-.26-.19-.54-.33z"
            />
          </svg>
        </Link>
      )}
    </div>
  );
}
