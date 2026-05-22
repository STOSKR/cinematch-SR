import type { Metadata } from "next";
import { Film } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import "./globals.css";
import { AuthModal } from "@/components/AuthModal";
import { PrimaryNav } from "@/components/PrimaryNav";
import { getSessionUser } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "CineMatch",
  description: "Aplicación para descubrir películas con recomendaciones explicables.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const user = await getSessionUser();

  return (
    <html lang="es">
      <body>
        <div className="app-shell">
          <header className="top-nav">
            <Link href="/" className="brand" aria-label="Inicio">
              <span className="brand-mark">
                <Film size={22} />
              </span>
              <span>
                <strong>CineMatch</strong>
                <span>Películas con criterio</span>
              </span>
            </Link>

            <PrimaryNav hasSession={Boolean(user)} />

            <Suspense fallback={<span className="auth-trigger skeleton-auth">Entrar</span>}>
              <AuthModal userEmail={user?.email ?? null} />
            </Suspense>
          </header>
          <main className="main">{children}</main>
        </div>
      </body>
    </html>
  );
}
