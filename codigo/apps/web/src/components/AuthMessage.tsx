export function AuthMessage({ error, notice }: { error?: string; notice?: string }) {
  if (!error && !notice) return null;

  const messages: Record<string, string> = {
    supabase: "Faltan las variables de entorno de Supabase.",
    credentials: "No se ha podido iniciar sesión con esas credenciales.",
    signup: "No se ha podido crear el usuario.",
    session: "Inicia sesión para continuar.",
    preferences: "No se han podido guardar las preferencias.",
  };

  const notices: Record<string, string> = {
    "check-email": "Cuenta creada. Revisa tu email y confirma el enlace antes de iniciar sesión.",
    confirmed: "Email confirmado. Ya puedes usar tu perfil.",
  };

  if (error) {
    return <p className="status error">{messages[error] ?? "Acción no completada."}</p>;
  }

  return <p className="status">{notices[notice ?? ""] ?? "Acción completada."}</p>;
}
