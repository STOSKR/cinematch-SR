"use client";

import { LogIn, UserPlus } from "lucide-react";

function openAuth(mode: "login" | "register") {
  window.dispatchEvent(new CustomEvent("cinematch:auth", { detail: { mode } }));
}

export function AuthPrompt() {
  return (
    <div className="auth-prompt-actions">
      <button className="button" type="button" onClick={() => openAuth("login")}>
        <LogIn size={17} />
        Entrar
      </button>
      <button className="button secondary" type="button" onClick={() => openAuth("register")}>
        <UserPlus size={17} />
        Crear cuenta
      </button>
    </div>
  );
}
