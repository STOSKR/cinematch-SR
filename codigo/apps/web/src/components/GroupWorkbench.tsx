"use client";

import { ChevronDown, Clock3, Plus, Search, UsersRound, X } from "lucide-react";
import type { KeyboardEvent } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { RecommendationList } from "@/components/RecommendationList";
import { TasteProfile } from "@/components/TasteProfile";
import { techniqueLabels, type Recommendation, type RecommendationFeedbackAction, type Technique } from "@/lib/demo-data";
import type { UserOption } from "@/lib/users";

type GroupWorkbenchProps = {
  initialUsers: UserOption[];
  registeredUser?: UserOption;
};

const modes: Array<{ value: Technique; label: string }> = [
  { value: "SRBC", label: techniqueLabels.SRBC },
  { value: "SRC", label: techniqueLabels.SRC },
  { value: "HIBRIDO", label: techniqueLabels.HIBRIDO },
];

const REGISTERED_MEMBER_ID = "registered:self";
const GROUP_OPTIONS_STORAGE_KEY = "cinematch:groupOptions";
const RECENT_USERS_STORAGE_KEY = "cinematch:recentDemoUsers";
const MIN_GROUP_SIZE = 2;
const MAX_GROUP_SIZE = 5;
const MAX_RECENT_USERS = 5;
const MAX_USER_RESULTS = 8;

function averagePreferences(users: UserOption[]) {
  if (!users.length) return [];
  const length = users[0]?.preferences.length ?? 0;
  return Array.from({ length }, (_, index) => {
    const sum = users.reduce((total, user) => total + Number(user.preferences[index] ?? 0), 0);
    return Math.round(sum / users.length);
  });
}

function toMemberToken(id: string) {
  return id === REGISTERED_MEMBER_ID ? REGISTERED_MEMBER_ID : `dataset:${id}`;
}

function isTechnique(value: unknown): value is Technique {
  return value === "SRBC" || value === "SRC" || value === "HIBRIDO";
}

export function GroupWorkbench({ initialUsers, registeredUser }: GroupWorkbenchProps) {
  const initialIds = initialUsers.slice(0, 3).map((user) => String(user.id));
  const [selectedIds, setSelectedIds] = useState<string[]>(initialIds);
  const [registeredProfile, setRegisteredProfile] = useState<UserOption | null>(registeredUser ?? null);
  const [candidateId, setCandidateId] = useState("");
  const [items, setItems] = useState<Recommendation[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState("Selecciona entre 2 y 5 perfiles.");
  const [activeMode, setActiveMode] = useState<Technique>("HIBRIDO");
  const hasLoadedStoredOptions = useRef(false);
  const [userQuery, setUserQuery] = useState("");
  const [isUserPickerOpen, setIsUserPickerOpen] = useState(false);
  const [recentUserIds, setRecentUserIds] = useState<string[]>([]);
  const userPickerRef = useRef<HTMLDivElement | null>(null);
  const [feedbackState, setFeedbackState] = useState<{
    movieId: number | null;
    action: RecommendationFeedbackAction | null;
    pending: boolean;
  }>({ movieId: null, action: null, pending: false });

  const allUsers = useMemo(
    () => (registeredProfile ? [registeredProfile, ...initialUsers] : initialUsers),
    [initialUsers, registeredProfile],
  );
  const selectedUsers = useMemo(
    () => selectedIds.map((id) => allUsers.find((user) => String(user.id) === id)).filter((user): user is UserOption => Boolean(user)),
    [allUsers, selectedIds],
  );
  const availableUsers = allUsers.filter((user) => !selectedIds.includes(String(user.id)));
  const groupPreferences = useMemo(() => averagePreferences(selectedUsers), [selectedUsers]);
  const members = selectedIds.map(toMemberToken);
  const canRequestGroup = selectedIds.length >= MIN_GROUP_SIZE && selectedIds.length <= MAX_GROUP_SIZE;
  const canAddMember = selectedIds.length < MAX_GROUP_SIZE && availableUsers.length > 0;
  const isAtMinGroupSize = selectedIds.length <= MIN_GROUP_SIZE;
  const isAtMaxGroupSize = selectedIds.length >= MAX_GROUP_SIZE;
  const canFeedback = selectedIds.includes(REGISTERED_MEMBER_ID);

  const usersById = useMemo(
    () => new Map(allUsers.map((user) => [String(user.id), user])),
    [allUsers],
  );

  const recentUsers = useMemo(
    () => recentUserIds.map((id) => usersById.get(id)).filter((user): user is UserOption => Boolean(user)),
    [recentUserIds, usersById],
  );

  const userResults = useMemo(() => {
    const query = userQuery.trim().toLowerCase();

    if (!query) {
      const recentSet = new Set(recentUsers.map((user) => String(user.id)));
      const starterUsers = availableUsers
        .filter((user) => !recentSet.has(String(user.id)))
        .slice(0, recentUsers.length ? 4 : MAX_USER_RESULTS);

      return [...recentUsers.filter(u => !selectedIds.includes(String(u.id))), ...starterUsers].slice(0, MAX_USER_RESULTS);
    }

    return availableUsers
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
  }, [availableUsers, recentUsers, userQuery, selectedIds]);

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
    if (hasLoadedStoredOptions.current) return;

    let stored: unknown = null;
    try {
      stored = JSON.parse(window.localStorage.getItem(GROUP_OPTIONS_STORAGE_KEY) ?? "null") as unknown;
    } catch {
      stored = null;
    }

    const storedRecentUserIds = (() => {
      try {
        return JSON.parse(window.localStorage.getItem(RECENT_USERS_STORAGE_KEY) ?? "[]") as unknown;
      } catch {
        return [];
      }
    })();

    if (stored && typeof stored === "object") {
      const options = stored as { selectedIds?: unknown; candidateId?: unknown; activeMode?: unknown };
      const validIds = new Set(allUsers.map((user) => String(user.id)));
      const nextSelectedIds = Array.isArray(options.selectedIds)
        ? Array.from(new Set(options.selectedIds.map(String)))
          .filter((id) => validIds.has(id))
          .slice(0, MAX_GROUP_SIZE)
        : [];

      window.queueMicrotask(() => {
        if (nextSelectedIds.length) setSelectedIds(nextSelectedIds);
        if (typeof options.candidateId === "string" && validIds.has(options.candidateId)) {
          setCandidateId(options.candidateId);
        }
        if (isTechnique(options.activeMode)) setActiveMode(options.activeMode);
        
        if (Array.isArray(storedRecentUserIds)) {
          setRecentUserIds(
            storedRecentUserIds
              .map(String)
              .filter((id) => allUsers.some((user) => String(user.id) === id))
              .slice(0, MAX_RECENT_USERS),
          );
        }
        hasLoadedStoredOptions.current = true;
      });
      return;
    }

    window.queueMicrotask(() => {
      if (Array.isArray(storedRecentUserIds)) {
        setRecentUserIds(
          storedRecentUserIds
            .map(String)
            .filter((id) => allUsers.some((user) => String(user.id) === id))
            .slice(0, MAX_RECENT_USERS),
        );
      }
    });

    hasLoadedStoredOptions.current = true;
  }, [allUsers]);

  useEffect(() => {
    if (!hasLoadedStoredOptions.current) return;

    window.localStorage.setItem(
      GROUP_OPTIONS_STORAGE_KEY,
      JSON.stringify({ selectedIds, candidateId, activeMode }),
    );
  }, [activeMode, candidateId, selectedIds]);

  function addCandidate(user: UserOption) {
    const id = String(user.id);
    if (!id || selectedIds.includes(id)) return;
    if (selectedIds.length >= MAX_GROUP_SIZE) {
      setError(`El grupo no puede tener más de ${MAX_GROUP_SIZE} perfiles.`);
      setMessage(`Límite alcanzado: ${MAX_GROUP_SIZE} perfiles.`);
      return;
    }
    
    setSelectedIds((value) => [...value, id]);
    setError(null);
    setMessage("Perfil añadido al grupo.");
    
    const nextRecentUserIds = [id, ...recentUserIds.filter((recentId) => recentId !== id)].slice(0, MAX_RECENT_USERS);
    setRecentUserIds(nextRecentUserIds);
    setUserQuery("");
    setIsUserPickerOpen(false);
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
      addCandidate(userResults[0]);
    }
  }

  function removeUser(id: string) {
    if (selectedIds.length <= MIN_GROUP_SIZE) {
      setError(`El grupo necesita al menos ${MIN_GROUP_SIZE} perfiles.`);
      setMessage(`Mínimo alcanzado: ${MIN_GROUP_SIZE} perfiles.`);
      return;
    }

    setError(null);
    setSelectedIds((value) => value.filter((item) => item !== id));
  }

  async function requestGroup() {
    if (selectedIds.length < MIN_GROUP_SIZE) {
      setError(`Añade al menos ${MIN_GROUP_SIZE} perfiles para calcular una recomendación de grupo.`);
      return;
    }

    if (selectedIds.length > MAX_GROUP_SIZE) {
      setError(`El grupo no puede tener más de ${MAX_GROUP_SIZE} perfiles.`);
      return;
    }

    const params = new URLSearchParams({
      members: members.join(","),
      technique: activeMode,
      n: "12",
      mode: "group",
    });

    setIsLoading(true);
    setError(null);
    setMessage("Buscando el punto común...");
    setItems([]);

    try {
      const response = await fetch(`/api/recommendations?${params.toString()}`);
      const payload = (await response.json().catch(() => null)) as { error?: string; recommendations?: Recommendation[] } | null;
      if (!response.ok) throw new Error(payload?.error ?? "No se pudo calcular el grupo.");
      setItems(payload?.recommendations ?? []);
      setMessage("Lista de grupo lista.");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "No se pudo calcular el grupo.");
    } finally {
      setIsLoading(false);
    }
  }

  async function handleFeedback(item: Recommendation, action: RecommendationFeedbackAction) {
    if (!canFeedback) return;

    setFeedbackState({ movieId: item.movieId, action, pending: true });
    setError(null);
    setMessage("Actualizando tus gustos...");

    try {
      const response = await fetch("/api/recommendations/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          movieId: item.movieId,
          action,
          technique: activeMode,
          n: 12,
          mode: "group",
          members,
        }),
      });
      const payload = (await response.json().catch(() => null)) as {
        error?: string;
        recommendations?: Recommendation[];
        profile?: UserOption;
      } | null;

      if (!response.ok) throw new Error(payload?.error ?? "No se pudo actualizar tus gustos.");

      setItems(payload?.recommendations ?? []);
      if (payload?.profile) setRegisteredProfile(payload.profile);
      setMessage(action === "like" ? "Tu perfil cuenta un poco más con esa línea." : "Tu perfil se ha alejado de esa línea.");
      setFeedbackState({ movieId: item.movieId, action, pending: false });
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "No se pudo actualizar tus gustos.");
      setFeedbackState({ movieId: item.movieId, action, pending: false });
    }
  }

  return (
    <section className="cinema-workbench section">
      <div className="control-panel selector-panel">
        <div className="panel-heading compact-heading">
          <span className="panel-icon"><UsersRound size={18} /></span>
          <div>
            <p className="eyebrow">Invitados</p>
            <h2>{selectedUsers.length} perfiles</h2>
          </div>
        </div>

        <div className="member-chips" aria-label="Perfiles seleccionados">
          {selectedUsers.map((user) => (
            <button
              className="member-chip"
              type="button"
              key={user.id}
              onClick={() => removeUser(String(user.id))}
              disabled={isAtMinGroupSize}
              title={isAtMinGroupSize ? `Mínimo de ${MIN_GROUP_SIZE} perfiles` : "Quitar perfil"}
            >
              {user.label}
              {!isAtMinGroupSize ? <X size={14} /> : null}
            </button>
          ))}
        </div>
        {isAtMinGroupSize ? (
          <p className="status compact-status">
            Mínimo de {MIN_GROUP_SIZE} perfiles: añade otro perfil antes de quitar uno.
          </p>
        ) : null}

        <div className="field profile-picker-field" ref={userPickerRef}>
          <div className="field-row">
            <label htmlFor="userId">Añadir perfil</label>
            {isAtMaxGroupSize ? (
              <span className="field-hint">Máximo de {MAX_GROUP_SIZE} perfiles</span>
            ) : recentUsers.length ? (
              <span className="field-hint"><Clock3 size={13} /> recientes</span>
            ) : null}
          </div>
          <div className={`${isUserPickerOpen ? "profile-combobox open" : "profile-combobox"} ${!canAddMember ? "disabled" : ""}`}>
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
              value={userQuery}
              placeholder="Buscar perfil 5, 50..."
              disabled={!canAddMember}
              onFocus={() => {
                if (selectedIds.length >= MAX_GROUP_SIZE) {
                  setError(`El grupo no puede tener más de ${MAX_GROUP_SIZE} perfiles.`);
                  setMessage(`Límite alcanzado: ${MAX_GROUP_SIZE} perfiles.`);
                  return;
                }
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
              <button
                type="button"
                className="profile-combobox-icon"
                aria-label="Abrir perfiles"
                disabled={!canAddMember}
                onClick={() => {
                  if (!canAddMember) {
                    if (selectedIds.length >= MAX_GROUP_SIZE) {
                      setError(`El grupo no puede tener más de ${MAX_GROUP_SIZE} perfiles.`);
                      setMessage(`Límite alcanzado: ${MAX_GROUP_SIZE} perfiles.`);
                    }
                    return;
                  }
                  setIsUserPickerOpen((value) => !value);
                }}
              >
                <ChevronDown size={16} />
              </button>
            )}
          </div>
          {isAtMaxGroupSize ? (
            <p className="status compact-status">
              Máximo de {MAX_GROUP_SIZE} perfiles alcanzado. Quita un perfil para añadir otro.
            </p>
          ) : null}

          {isUserPickerOpen && !isAtMaxGroupSize ? (
            <div className="profile-options" id="userId-options" role="listbox">
              <div className="profile-options-head">
                <span>{userQuery ? "Resultados" : recentUsers.length ? "Recientes y sugeridos" : "Perfiles disponibles"}</span>
                <strong>{selectedIds.length}/{MAX_GROUP_SIZE}</strong>
              </div>

              {userResults.length ? (
                userResults.map((user) => {
                  const recent = recentUserIds.includes(String(user.id));

                  return (
                    <button
                      type="button"
                      className="profile-option"
                      key={user.id}
                      role="option"
                      aria-selected={false}
                      onClick={() => addCandidate(user)}
                    >
                      <span>
                        <strong>{user.label}</strong>
                        <small>{user.topGenres.slice(0, 3).join(" / ") || "Sin gustos destacados"}</small>
                      </span>
                      {recent ? <Clock3 size={15} /> : <Plus size={16} />}
                    </button>
                  );
                })
              ) : (
                <p className="profile-option-empty">
                  {selectedIds.length >= MAX_GROUP_SIZE ? `Máximo de ${MAX_GROUP_SIZE} perfiles alcanzado.` : "No hay perfiles que coincidan."}
                </p>
              )}
            </div>
          ) : null}
        </div>

        <TasteProfile title="Gusto combinado" preferences={groupPreferences} emptyLabel="Añade al menos dos perfiles para ver el centro del grupo." compact />

        <details className="advanced-mode">
          <summary>
            <span>Ajustes</span>
            <ChevronDown size={16} />
          </summary>
          <div className="field">
            <label htmlFor="group-technique">Modo</label>
            <select id="group-technique" value={activeMode} onChange={(event) => setActiveMode(event.target.value as Technique)}>
              {modes.map((mode) => (
                <option key={mode.value} value={mode.value}>{mode.label}</option>
              ))}
            </select>
          </div>
        </details>

        <button className="button" type="button" onClick={requestGroup} disabled={isLoading || !canRequestGroup}>
          <UsersRound size={17} />
          {isLoading ? "Calculando..." : "Ver películas"}
        </button>
        <p className={`status ${error ? "error" : isLoading ? "loading" : ""}`}>{error ?? message}</p>
      </div>

      <div className="results-panel film-results">
        <div className="results-head">
          <div>
            <p className="eyebrow">Consenso</p>
            <h2>{items.length ? "Películas para todos" : "La lista del grupo aparecerá aquí"}</h2>
          </div>
        </div>
        <RecommendationList
          items={items}
          isLoading={isLoading}
          technique={activeMode}
          onFeedback={canFeedback ? handleFeedback : undefined}
          feedbackMovieId={feedbackState.movieId}
          feedbackAction={feedbackState.action}
          feedbackPending={feedbackState.pending}
        />
      </div>
    </section>
  );
}
