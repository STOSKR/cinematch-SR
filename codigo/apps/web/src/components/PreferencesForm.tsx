"use client";

import { Save } from "lucide-react";
import { useState } from "react";
import { updatePreferences } from "@/app/auth/actions";
import { SwipeOnboarding } from "@/components/SwipeOnboarding";
import type { Recommendation } from "@/lib/demo-data";
import { GENRES } from "@/lib/genres";

type PreferencesFormProps = {
  initialDisplayName: string;
  initialPreferences: number[];
  onboardingMovies: Recommendation[];
};

function normalize(preferences: number[]) {
  return GENRES.map((_, index) => {
    const raw = Number(preferences[index] ?? 0);
    return Number.isFinite(raw) ? Math.min(100, Math.max(0, Math.round(raw))) : 0;
  });
}

export function PreferencesForm({ initialDisplayName, initialPreferences, onboardingMovies }: PreferencesFormProps) {
  const [displayName, setDisplayName] = useState(initialDisplayName);
  const [preferences, setPreferences] = useState(() => normalize(initialPreferences));

  return (
    <form action={updatePreferences} className="preferences-form">
      <input type="hidden" name="preferences" value={JSON.stringify(preferences)} />

      <section className="panel form profile-settings-panel">
        <div className="field">
          <label htmlFor="display_name">Nombre visible</label>
          <input id="display_name" name="display_name" value={displayName} onChange={(event) => setDisplayName(event.target.value)} />
        </div>
        <button className="button" type="submit">
          <Save size={17} />
          Guardar
        </button>
      </section>

      <div className="profile-swipe-editor">
        <SwipeOnboarding
          movies={onboardingMovies}
          initialPreferences={preferences}
          onPreferencesChange={setPreferences}
          completionType="submit"
          completionLabel="Guardar cambios"
          completeTitle="Gustos listos."
          completeDescription="Guarda y vuelve a tu fila cuando quieras."
          sideEyebrow="Mapa de gustos"
          sideTitle="Tus géneros favoritos"
          sideDescription="Acepta películas para subir géneros; rechaza para bajarlos."
        />
      </div>
    </form>
  );
}
