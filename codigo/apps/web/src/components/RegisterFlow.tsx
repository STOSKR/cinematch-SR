"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import { useState } from "react";
import { signUp } from "@/app/auth/actions";
import { AuthMessage } from "@/components/AuthMessage";
import { SwipeOnboarding } from "@/components/SwipeOnboarding";
import { GENRES } from "@/lib/genres";

type RegisterFlowProps = {
  error?: string;
};

export function RegisterFlow({ error }: RegisterFlowProps) {
  const [step, setStep] = useState<"account" | "taste">("account");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [preferences, setPreferences] = useState(() => GENRES.map(() => 0));

  if (step === "taste") {
    return (
      <form action={signUp}>
        <input type="hidden" name="display_name" value={displayName} />
        <input type="hidden" name="email" value={email} />
        <input type="hidden" name="password" value={password} />
        <input type="hidden" name="preferences" value={JSON.stringify(preferences)} />

        <div className="button-row section">
          <button className="button secondary" type="button" onClick={() => setStep("account")}>
            <ArrowLeft size={17} />
            Datos de cuenta
          </button>
        </div>

        <SwipeOnboarding
          onPreferencesChange={setPreferences}
          completionType="submit"
          completionLabel="Crear perfil"
          completeTitle="Perfil listo para crear tu cuenta."
          completeDescription="Guardaremos este vector de gustos junto a tu usuario. Después tendrás que confirmar el email."
          sideEyebrow="Registro"
          sideTitle="Tus swipes se guardarán como preferencias iniciales."
          sideDescription="Cada me gusta suma afinidad a los géneros de la película. El vector final se guarda en Supabase en el mismo orden que usa el recomendador."
        />
      </form>
    );
  }

  return (
    <form
      className="panel form section"
      onSubmit={(event) => {
        event.preventDefault();
        setStep("taste");
      }}
    >
      <AuthMessage error={error} />
      <div className="grid-2">
        <div className="field">
          <label htmlFor="display_name">Nombre</label>
          <input id="display_name" name="display_name" value={displayName} onChange={(event) => setDisplayName(event.target.value)} required />
        </div>
        <div className="field">
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
        </div>
      </div>
      <div className="field">
        <label htmlFor="password">Contraseña</label>
        <input id="password" name="password" type="password" minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} required />
      </div>

      <button className="button" type="submit">
        <ArrowRight size={17} />
        Elegir películas
      </button>
      <p className="muted">
        Primero creamos los datos de acceso. Después eliges películas con un flujo tipo Tinder y se genera tu vector de preferencias.
      </p>
    </form>
  );
}
