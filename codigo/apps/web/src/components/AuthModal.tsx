"use client";

import { Eye, EyeOff, LogIn, LogOut, UserPlus, X } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import type { CSSProperties } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { signIn, signOut, signUp } from "@/app/auth/actions";
import { AuthMessage } from "@/components/AuthMessage";

type AuthMode = "login" | "register";

type AuthModalProps = {
  userEmail: string | null;
};

function cleanRedirect(pathname: string, searchParams: URLSearchParams) {
  const params = new URLSearchParams(searchParams);
  ["auth", "error", "notice"].forEach((key) => params.delete(key));
  const query = params.toString();
  return query ? `${pathname}?${query}` : pathname;
}

export function AuthModal({ userEmail }: AuthModalProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const eyesRef = useRef<HTMLDivElement | null>(null);
  const [mode, setMode] = useState<AuthMode>("login");
  const [open, setOpen] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [eye, setEye] = useState({ x: 0, y: 0 });
  const authParam = searchParams.get("auth") as AuthMode | null;
  const error = searchParams.get("error") ?? undefined;
  const notice = searchParams.get("notice") ?? undefined;
  const redirectTo = useMemo(() => cleanRedirect(pathname, searchParams), [pathname, searchParams]);
  const isAuthDialogOpen = open && !userEmail;

  useEffect(() => {
    let timer: number | null = null;

    if (authParam === "login" || authParam === "register" || error || notice) {
      timer = window.setTimeout(() => {
        setMode(authParam === "register" ? "register" : "login");
        setOpen(true);
      }, 0);
    }

    return () => {
      if (timer) window.clearTimeout(timer);
    };
  }, [authParam, error, notice]);

  useEffect(() => {
    function openAuth(event: Event) {
      const custom = event as CustomEvent<{ mode?: AuthMode }>;
      setMode(custom.detail?.mode ?? "login");
      setOpen(true);
    }

    window.addEventListener("cinematch:auth", openAuth);
    return () => window.removeEventListener("cinematch:auth", openAuth);
  }, []);

  useEffect(() => {
    if (!isAuthDialogOpen) return undefined;

    const bodyOverflow = document.body.style.overflow;
    const htmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = bodyOverflow;
      document.documentElement.style.overflow = htmlOverflow;
    };
  }, [isAuthDialogOpen]);

  function trackEyes(clientX: number, clientY: number) {
    const bounds = eyesRef.current?.getBoundingClientRect();
    if (!bounds) return;
    const centerX = bounds.left + bounds.width / 2;
    const centerY = bounds.top + bounds.height / 2;
    const dx = clientX < bounds.left ? -1 : clientX > bounds.right ? 1 : 0;
    const dy = clientY < bounds.top ? -1 : clientY > bounds.bottom ? 1 : 0;

    setEye({
      x: dx === 0 ? Math.max(-2, Math.min(2, (clientX - centerX) / 40)) : dx * 5,
      y: dy === 0 ? Math.max(-1.5, Math.min(1.5, (clientY - centerY) / 42)) : dy * 4,
    });
  }

  if (userEmail) {
    return (
      <form action={signOut} className="account-chip">
        <span>{userEmail}</span>
        <button type="submit" title="Salir" aria-label="Cerrar sesión">
          <LogOut size={16} />
        </button>
      </form>
    );
  }

  return (
    <>
      {isAuthDialogOpen ? (
        <div
          className="auth-backdrop"
          role="presentation"
          onPointerMove={(event) => trackEyes(event.clientX, event.clientY)}
          onMouseLeave={() => setEye({ x: 0, y: 0 })}
        >
          <div className="auth-dialog" role="dialog" aria-modal="true" aria-label="Acceso a CineMatch">
            <button className="modal-close" type="button" onClick={() => setOpen(false)} aria-label="Cerrar">
              <X size={18} />
            </button>

            <div className="auth-mascot" style={{ "--eye-x": `${eye.x}px`, "--eye-y": `${eye.y}px` } as CSSProperties}>
              <div className={showPassword ? "mascot-head covered" : "mascot-head"} ref={eyesRef}>
                <span className="mascot-eye left"><span /></span>
                <span className="mascot-eye right"><span /></span>
                <span className="mascot-smile" />
                <span className={showPassword ? "mascot-hand cover left" : "mascot-hand left"} />
                <span className={showPassword ? "mascot-hand cover right" : "mascot-hand right"} />
              </div>
              <span className="mascot-body" />
            </div>

            <div className="auth-copy">
              <p className="eyebrow">CineMatch</p>
              <h2>{mode === "login" ? "Vuelve a tu perfil." : "Crea tu butaca."}</h2>
            </div>

            <div className="auth-switch" role="tablist" aria-label="Acceso o registro">
              <button type="button" className={mode === "login" ? "active" : ""} onClick={() => setMode("login")}>
                Entrar
              </button>
              <button type="button" className={mode === "register" ? "active" : ""} onClick={() => setMode("register")}>
                Registro
              </button>
            </div>

            <AuthMessage error={error} notice={notice} />

            <form className="auth-form" action={mode === "login" ? signIn : signUp}>
              <input type="hidden" name="redirect_to" value={redirectTo} />
              {mode === "register" ? (
                <>
                  <input type="hidden" name="preferences" value="[]" />
                  <div className="field">
                    <label htmlFor="auth-display-name">Nombre</label>
                    <input id="auth-display-name" name="display_name" required />
                  </div>
                </>
              ) : null}

              <div className="field">
                <label htmlFor="auth-email">Email</label>
                <input id="auth-email" name="email" type="email" required />
              </div>

              <div className="field password-field">
                <label htmlFor="auth-password">Contraseña</label>
                <div>
                  <input id="auth-password" name="password" type={showPassword ? "text" : "password"} minLength={mode === "register" ? 8 : undefined} required />
                  <button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}>
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>

              <button className="button" type="submit">
                {mode === "login" ? <LogIn size={17} /> : <UserPlus size={17} />}
                {mode === "login" ? "Entrar" : "Crear perfil"}
              </button>
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}
