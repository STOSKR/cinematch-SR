"use client";

import { Check, ChevronDown, Clapperboard, Clock3, Play, Search, SlidersHorizontal, UserRound, X } from "lucide-react";
import type { FormEvent, KeyboardEvent } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { RecommendationList } from "@/components/RecommendationList";
import { TasteProfile } from "@/components/TasteProfile";
import { techniqueLabels, type Recommendation, type RecommendationFeedbackAction, type Technique } from "@/lib/demo-data";
import type { UserOption } from "@/lib/users";

type RecommendationWorkbenchProps = {
  initialUsers: UserOption[];
  hasSession: boolean;
  initialRegisteredProfile?: UserOption;
};

type ApiProfile = {
  id: number | string;
  label: string;
  preferences: number[];
  topGenres: string[];
};

const modes: Array<{ value: Technique; label: string }> = [
  { value: "SRBC", label: techniqueLabels.SRBC },
  { value: "SRC", label: techniqueLabels.SRC },
  { value: "HIBRIDO", label: techniqueLabels.HIBRIDO },
];

const USER_STORAGE_KEY = "cinematch:selectedDemoUser";
const RECENT_USERS_STORAGE_KEY = "cinematch:recentDemoUsers";
const RECOMMEND_OPTIONS_STORAGE_KEY = "cinematch:recommendOptions";
const MAX_RECENT_USERS = 5;
const MAX_USER_RESULTS = 8;

function openAuth() {
  window.dispatchEvent(new CustomEvent("cinematch:auth", { detail: { mode: "login" } }));
}

function isTechnique(value: unknown): value is Technique {
  return value === "SRBC" || value === "SRC" || value === "HIBRIDO";
}

export function RecommendationWorkbench({ initialUsers, hasSession, initialRegisteredProfile }: RecommendationWorkbenchProps) {
  const [items, setItems] = useState<Recommendation[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState("Elige un perfil y prepara la fila.");
  const [count, setCount] = useState(10);
  const [activeMode, setActiveMode] = useState<Technique>("HIBRIDO");
  const [selectedUserId, setSelectedUserId] = useState(String(initialUsers[0]?.id ?? ""));
  const [userQuery, setUserQuery] = useState("");
  const [isUserPickerOpen, setIsUserPickerOpen] = useState(false);
  const [recentUserIds, setRecentUserIds] = useState<string[]>([]);
  const hasLoadedStoredUser = useRef(false);
  const userPickerRef = useRef<HTMLDivElement | null>(null);
  const [userSource, setUserSource] = useState<"dataset" | "registered">("dataset");
  const [registeredProfile, setRegisteredProfile] = useState<ApiProfile | null>(initialRegisteredProfile ?? null);
  const [demoProfiles, setDemoProfiles] = useState<Record<string, ApiProfile>>({});
  const [feedbackState, setFeedbackState] = useState<{
    movieId: number | null;
    action: RecommendationFeedbackAction | null;
    pending: boolean;
  }>({ movieId: null, action: null, pending: false });

  const usersById = useMemo(
    () => new Map(initialUsers.map((user) => [String(user.id), user])),
    [initialUsers],
  );
  const selectedUser = useMemo(
    () => demoProfiles[selectedUserId] ?? initialUsers.find((user) => String(user.id) === selectedUserId),
    [demoProfiles, initialUsers, selectedUserId],
  );
  const recentUsers = useMemo(
    () => recentUserIds.map((id) => usersById.get(id)).filter((user): user is UserOption => Boolean(user)),
    [recentUserIds, usersById],
  );
  const userResults = useMemo(() => {
    const query = userQuery.trim().toLowerCase();

    if (!query) {
      const recentSet = new Set(recentUsers.map((user) => String(user.id)));
      const starterUsers = initialUsers
        .filter((user) => !recentSet.has(String(user.id)) && String(user.id) !== selectedUserId)
        .slice(0, recentUsers.length ? 4 : MAX_USER_RESULTS);

      return [...recentUsers, ...starterUsers].slice(0, MAX_USER_RESULTS);
    }

    return initialUsers
      .map((user) => {
        const id = String(user.id);
        const label = user.label.toLowerCase();
        const score = id === query ? 0 : id.startsWith(query) ? 1 : label.includes(query) ? 2 : id.includes(query) ? 3 : null;
        return score === null ? null : { user, score };
      })
      .filter((item): item is { user: UserOption; score: number } => Boolean(item))
      .sort((a, b) => a.score - b.score || Number(a.user.id) - Number(b.user.id))
      .slice(0, MAX_USER_RESULTS)
      .map((item) => item.user);
  }, [initialUsers, recentUsers, selectedUserId, userQuery]);
  const hasDatasetSelection = Boolean(selectedUser);
  const visibleProfile = userSource === "registered" ? registeredProfile : selectedUser;
  const profileTitle = userSource === "registered" ? "Mi perfil" : visibleProfile?.label ?? "Perfil demo";
  const activeGenres = visibleProfile?.topGenres ?? [];

  useEffect(() => {
    const storedUserId = window.localStorage.getItem(USER_STORAGE_KEY);
    const storedOptions = (() => {
      try {
        return JSON.parse(window.localStorage.getItem(RECOMMEND_OPTIONS_STORAGE_KEY) ?? "null") as unknown;
      } catch {
        return null;
      }
    })();
    const storedRecentUserIds = (() => {
      try {
        return JSON.parse(window.localStorage.getItem(RECENT_USERS_STORAGE_KEY) ?? "[]") as unknown;
      } catch {
        return [];
      }
    })();
    window.queueMicrotask(() => {
      if (storedUserId && initialUsers.some((user) => String(user.id) === storedUserId)) {
        setSelectedUserId(storedUserId);
      }
      if (Array.isArray(storedRecentUserIds)) {
        setRecentUserIds(
          storedRecentUserIds
            .map(String)
            .filter((id) => initialUsers.some((user) => String(user.id) === id))
            .slice(0, MAX_RECENT_USERS),
        );
      }
      if (storedOptions && typeof storedOptions === "object") {
        const options = storedOptions as { count?: unknown; activeMode?: unknown; userSource?: unknown };
        const storedCount = Number(options.count);

        if (Number.isFinite(storedCount)) setCount(Math.max(6, Math.min(20, storedCount)));
        if (isTechnique(options.activeMode)) setActiveMode(options.activeMode);
        if (options.userSource === "registered" && hasSession) setUserSource("registered");
        if (options.userSource === "dataset") setUserSource("dataset");
      }
      hasLoadedStoredUser.current = true;
    });
  }, [hasSession, initialUsers]);

  useEffect(() => {
    if (!isUserPickerOpen) return undefined;

    function closeOnPointerDown(event: PointerEvent) {
      if (!userPickerRef.current?.contains(event.target as Node)) {
        setIsUserPickerOpen(false);
        setUserQuery("");
      }
    }

    document.addEventListener("pointerdown", closeOnPointerDown);
    return () => document.removeEventListener("pointerdown", closeOnPointerDown);
  }, [isUserPickerOpen]);

  useEffect(() => {
    if (hasLoadedStoredUser.current && selectedUserId) {
      window.localStorage.setItem(USER_STORAGE_KEY, selectedUserId);
    }
  }, [selectedUserId]);

  useEffect(() => {
    if (!hasLoadedStoredUser.current) return;

    window.localStorage.setItem(
      RECOMMEND_OPTIONS_STORAGE_KEY,
      JSON.stringify({ count, activeMode, userSource }),
    );
  }, [activeMode, count, userSource]);

  function selectDemoUser(user: UserOption) {
    const id = String(user.id);
    const nextRecentUserIds = [id, ...recentUserIds.filter((recentId) => recentId !== id)].slice(0, MAX_RECENT_USERS);

    setSelectedUserId(id);
    setRecentUserIds(nextRecentUserIds);
    setUserQuery("");
    setIsUserPickerOpen(false);
    window.localStorage.setItem(USER_STORAGE_KEY, id);
    window.localStorage.setItem(RECENT_USERS_STORAGE_KEY, JSON.stringify(nextRecentUserIds));
  }

  function handleUserSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      setIsUserPickerOpen(false);
      setUserQuery("");
      return;
    }

    if (event.key === "Enter" && isUserPickerOpen && userResults[0]) {
      event.preventDefault();
      selectDemoUser(userResults[0]);
    }
  }

  async function requestRecommendations(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (userSource === "dataset" && !hasDatasetSelection) {
      setError("Selecciona un usuario del dataset.");
      return;
    }

    const params = new URLSearchParams({
      userId: userSource === "dataset" ? selectedUserId : "",
      userSource,
      technique: activeMode,
      n: String(count),
    });

    if (userSource === "dataset" && selectedUser) {
      params.set("preferences", JSON.stringify(selectedUser.preferences));
    }

    setIsLoading(true);
    setError(null);
    setMessage(userSource === "registered" ? "Leyendo tu perfil..." : "Preparando tu fila...");
    setItems([]);

    try {
      const response = await fetch(`/api/recommendations?${params.toString()}`);
      const payload = (await response.json().catch(() => null)) as {
        error?: string;
        recommendations?: Recommendation[];
        profile?: ApiProfile;
      } | null;

      if (!response.ok) {
        throw new Error(payload?.error ?? "No se pudo cargar el catálogo.");
      }

      setItems(payload?.recommendations ?? []);
      if (payload?.profile && userSource === "registered") setRegisteredProfile(payload.profile);
      if (payload?.profile && userSource === "dataset") {
        setDemoProfiles((profiles) => ({ ...profiles, [selectedUserId]: payload.profile as ApiProfile }));
      }
      setMessage("Lista lista.");
    } catch (requestError) {
      const text = requestError instanceof Error ? requestError.message : "No se pudo cargar el catálogo.";
      setError(text);
    } finally {
      setIsLoading(false);
    }
  }

  async function handleFeedback(item: Recommendation, action: RecommendationFeedbackAction) {
    const currentProfile = visibleProfile;
    if (!currentProfile) {
      setError("Selecciona un perfil antes de actualizar gustos.");
      return;
    }

    setFeedbackState({ movieId: item.movieId, action, pending: true });
    setError(null);
    setMessage("Actualizando gustos...");

    try {
      const response = await fetch("/api/recommendations/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          movieId: item.movieId,
          action,
          technique: activeMode,
          n: count,
          mode: "individual",
          userSource,
          userId: userSource === "dataset" ? selectedUserId : undefined,
          preferences: currentProfile.preferences,
        }),
      });
      const payload = (await response.json().catch(() => null)) as {
        error?: string;
        recommendations?: Recommendation[];
        profile?: ApiProfile;
      } | null;

      if (!response.ok) throw new Error(payload?.error ?? "No se pudo actualizar tus gustos.");

      setItems(payload?.recommendations ?? []);
      if (payload?.profile && userSource === "registered") setRegisteredProfile(payload.profile);
      if (payload?.profile && userSource === "dataset") {
        setDemoProfiles((profiles) => ({ ...profiles, [selectedUserId]: payload.profile as ApiProfile }));
      }
      setMessage(action === "like" ? "Gustos reforzados." : "Gustos ajustados.");
      setFeedbackState({ movieId: item.movieId, action, pending: false });
    } catch (requestError) {
      const text = requestError instanceof Error ? requestError.message : "No se pudo actualizar tus gustos.";
      setError(text);
      setFeedbackState({ movieId: item.movieId, action, pending: false });
    }
  }

  return (
    <section className="cinema-workbench section">
      <form className="control-panel selector-panel" onSubmit={requestRecommendations}>
        <div className="panel-heading compact-heading">
          <span className="panel-icon"><UserRound size={18} /></span>
          <div>
            <p className="eyebrow">Elige butaca</p>
            <h2>{userSource === "registered" ? "Tu cuenta" : "Perfil demo"}</h2>
          </div>
        </div>

        {hasSession ? (
          <div className="source-toggle" role="radiogroup" aria-label="Tipo de perfil">
            <button type="button" className={userSource === "dataset" ? "active" : ""} onClick={() => setUserSource("dataset")}>
              Catálogo
            </button>
            <button type="button" className={userSource === "registered" ? "active" : ""} onClick={() => setUserSource("registered")}>
              Mi perfil
            </button>
          </div>
        ) : null}

        {userSource === "dataset" ? (
          <div className="field profile-picker-field" ref={userPickerRef}>
            <div className="field-row">
              <label htmlFor="userId">Usuario</label>
              {recentUsers.length ? <span className="field-hint"><Clock3 size={13} /> recientes</span> : null}
            </div>
            <div className={isUserPickerOpen ? "profile-combobox open" : "profile-combobox"}>
              <Search size={17} />
              <input
                id="userId"
                name="userId"
                type="text"
                role="combobox"
                aria-expanded={isUserPickerOpen}
                aria-controls="userId-options"
                aria-autocomplete="list"
                autoComplete="off"
                value={isUserPickerOpen ? userQuery : selectedUser?.label ?? ""}
                placeholder="Buscar perfil 5, 50, 500..."
                disabled={!initialUsers.length}
                onFocus={() => {
                  setIsUserPickerOpen(true);
                  setUserQuery("");
                }}
                onChange={(event) => {
                  setUserQuery(event.target.value);
                  setIsUserPickerOpen(true);
                }}
                onKeyDown={handleUserSearchKeyDown}
              />
              {isUserPickerOpen && userQuery ? (
                <button type="button" className="profile-combobox-icon" aria-label="Limpiar búsqueda" onClick={() => setUserQuery("")}>
                  <X size={15} />
                </button>
              ) : (
                <button type="button" className="profile-combobox-icon" aria-label="Abrir perfiles" onClick={() => setIsUserPickerOpen((value) => !value)}>
                  <ChevronDown size={16} />
                </button>
              )}
            </div>

            {isUserPickerOpen ? (
              <div className="profile-options" id="userId-options" role="listbox">
                <div className="profile-options-head">
                  <span>{userQuery ? "Resultados" : recentUsers.length ? "Recientes y sugeridos" : "Perfiles disponibles"}</span>
                  <strong>{initialUsers.length}</strong>
                </div>

                {userResults.length ? (
                  userResults.map((user) => {
                    const selected = String(user.id) === selectedUserId;
                    const recent = recentUserIds.includes(String(user.id));

                    return (
                      <button
                        type="button"
                        className={selected ? "profile-option selected" : "profile-option"}
                        key={user.id}
                        role="option"
                        aria-selected={selected}
                        onClick={() => selectDemoUser(user)}
                      >
                        <span>
                          <strong>{user.label}</strong>
                          <small>{user.topGenres.slice(0, 3).join(" / ") || "Sin gustos destacados"}</small>
                        </span>
                        {selected ? <Check size={16} /> : recent ? <Clock3 size={15} /> : null}
                      </button>
                    );
                  })
                ) : (
                  <p className="profile-option-empty">No hay perfiles que coincidan.</p>
                )}
              </div>
            ) : null}
          </div>
        ) : hasSession ? (
          <p className="status compact-status">
            {registeredProfile?.preferences.some((value) => value > 0)
              ? "Gustos guardados cargados."
              : "Guarda gustos en Mi perfil para mejorar tu fila."}
          </p>
        ) : (
          <button className="button secondary" type="button" onClick={openAuth}>
            <UserRound size={17} />
            Entrar o crear cuenta
          </button>
        )}

        <TasteProfile
          title={userSource === "dataset" && !hasDatasetSelection ? "Sin usuario" : profileTitle}
          preferences={visibleProfile?.preferences ?? []}
          emptyLabel={userSource === "registered" ? "Aún no hay gustos guardados." : "Este perfil no tiene preferencias."}
          compact
        />

        <div className="field range-field">
          <div className="field-row">
            <label htmlFor="n">Peliculas</label>
            <output htmlFor="n">{count}</output>
          </div>
          <input
            id="n"
            name="n"
            type="range"
            min="6"
            max="20"
            value={count}
            onChange={(event) => setCount(Number(event.target.value))}
          />
        </div>

        <details className="advanced-mode">
          <summary>
            <span><SlidersHorizontal size={16} /> Ajustes</span>
            <ChevronDown size={16} />
          </summary>
          <div className="field">
            <label htmlFor="technique">Modo</label>
            <select id="technique" value={activeMode} onChange={(event) => setActiveMode(event.target.value as Technique)}>
              {modes.map((mode) => (
                <option key={mode.value} value={mode.value}>{mode.label}</option>
              ))}
            </select>
          </div>
        </details>

        <button className="button" type="submit" disabled={isLoading || (userSource === "dataset" && !hasDatasetSelection)}>
          <Play size={17} />
          {isLoading ? "Preparando..." : "Ver películas"}
        </button>
        <p className={`status ${error ? "error" : isLoading ? "loading" : ""}`}>{error ?? message}</p>
      </form>

      <div className="results-panel film-results">
        <div className="results-head">
          <div>
            <p className="eyebrow">Recomendadas</p>
            <h2>{items.length ? `${items.length} películas para ${profileTitle}` : "La lista aparecerá aquí"}</h2>
          </div>
          {activeGenres.length ? (
            <div className="taste-chips compact">
              {activeGenres.slice(0, 3).map((genre) => (
                <span className="tag warm" key={genre}>{genre}</span>
              ))}
            </div>
          ) : (
            <span className="soft-pill"><Clapperboard size={15} /> CineMatch</span>
          )}
        </div>

        <RecommendationList
          items={items}
          isLoading={isLoading}
          technique={activeMode}
          activeGenres={activeGenres}
          onFeedback={handleFeedback}
          feedbackMovieId={feedbackState.movieId}
          feedbackAction={feedbackState.action}
          feedbackPending={feedbackState.pending}
        />
      </div>
    </section>
  );
}
