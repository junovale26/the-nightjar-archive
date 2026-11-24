
import { useCallback, useEffect, useMemo, useState } from "react";
import "./relationships.css";

type Universe = {
  id: string;
  title: string;
};

type CharacterVersion = {
  id: string;
  character_id: string;
  universe_id: string;
  version_name: string | null;
  canonical_name?: string;
  title?: string;
  summary?: string;
};

type Strand = {
  id?: string;
  relationship_type: string;
  custom_label: string;
  color: string;
  intensity: number | null;
  status: "active" | "ended";
  visibility: "private" | "public";
  description: string;
};

type Perspective = {
  id?: string;
  perspective_character_version_id: string;
  other_character_version_id: string;
  perspective_mode: "independent" | "paired";
  notes: string;
  strands: Strand[];
};

type Relationship = {
  id: string;
  universe_id: string;
  character_a_version_id: string;
  character_b_version_id: string;
  title: string | null;
  notes: string | null;
  perspectives: Perspective[];
  created_at?: string;
  updated_at?: string;
};

const emptyStrand = (): Strand => ({
  relationship_type: "other",
  custom_label: "",
  color: "#82917a",
  intensity: null,
  status: "active",
  visibility: "public",
  description: "",
});

const emptyPerspective = (
  characterId: string,
  otherId: string,
): Perspective => ({
  perspective_character_version_id: characterId,
  other_character_version_id: otherId,
  perspective_mode: "independent",
  notes: "",
  strands: [emptyStrand()],
});

async function api<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch(path, {
    ...options,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      data.error || data.message || `Request failed (${response.status})`,
    );
  }

  return data as T;
}

export default function RelationshipsWorkspace() {
  const [universes, setUniverses] = useState<Universe[]>([]);
  const [versions, setVersions] = useState<CharacterVersion[]>([]);
  const [relationships, setRelationships] = useState<Relationship[]>([]);

  const [universeId, setUniverseId] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [editing, setEditing] = useState<Relationship | null>(null);
  const [creating, setCreating] = useState(false);

  const [form, setForm] = useState({
    character_a_version_id: "",
    character_b_version_id: "",
    title: "",
    notes: "",
    perspectives: [] as Perspective[],
  });

  const currentUniverse = universes.find(
    (item) => item.id === universeId,
  );

  const universeVersions = useMemo(
    () => versions.filter((item) => item.universe_id === universeId),
    [versions, universeId],
  );

  const characterName = useCallback(
    (id: string) => {
      const version = versions.find((item) => item.id === id);
      if (!version) return "Unknown character";

      return (
        version.canonical_name ||
        version.title ||
        version.version_name ||
        "Unnamed character"
      );
    },
    [versions],
  );

  const loadRelationships = useCallback(async () => {
    if (!universeId) {
      setRelationships([]);
      return;
    }

    const result = await api<{ relationships: Relationship[] }>(
      `/admin/api/relationships?universe_id=${encodeURIComponent(universeId)}`,
    );

    setRelationships(result.relationships || []);
  }, [universeId]);

  const loadInitialData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [universeResult, characterResult] = await Promise.all([
        api<{ universes: Universe[] }>("/admin/api/universes"),
        api<{ characters: Array<{ id: string }> }>(
          "/admin/api/characters",
        ),
      ]);

      const loadedUniverses = universeResult.universes || [];
      setUniverses(loadedUniverses);

      const characterDetails = await Promise.all(
        (characterResult.characters || []).map((character) =>
          api<{
            versions?: CharacterVersion[];
          }>(`/admin/api/characters/${character.id}`).catch(() => ({
            versions: [],
          })),
        ),
      );

      const loadedVersions = characterDetails.flatMap(
        (detail) => detail.versions || [],
      );

      setVersions(loadedVersions);

      if (loadedUniverses.length) {
        setUniverseId((current) =>
          current || loadedUniverses[0].id,
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load relationships.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadInitialData();
  }, [loadInitialData]);

  useEffect(() => {
    void loadRelationships().catch((err) => {
      setError(
        err instanceof Error ? err.message : "Could not load relationships.",
      );
    });
  }, [loadRelationships]);

  const filteredRelationships = useMemo(() => {
    return relationships.filter((relationship) => {
      const names = [
        characterName(relationship.character_a_version_id),
        characterName(relationship.character_b_version_id),
        relationship.title || "",
      ]
        .join(" ")
        .toLowerCase();

      const matchesSearch = names.includes(search.toLowerCase());

      const strands = relationship.perspectives?.flatMap(
        (perspective) => perspective.strands || [],
      ) || [];

      const matchesFilter =
        filter === "all" ||
        (filter === "active" &&
          strands.some((strand) => strand.status === "active")) ||
        (filter === "ended" &&
          strands.length > 0 &&
          strands.every((strand) => strand.status === "ended"));

      return matchesSearch && matchesFilter;
    });
  }, [relationships, search, filter, characterName]);

  function startCreate() {
    setEditing(null);
    setForm({
      character_a_version_id: "",
      character_b_version_id: "",
      title: "",
      notes: "",
      perspectives: [],
    });
    setCreating(true);
  }

  function startEdit(relationship: Relationship) {
    setEditing(relationship);
    setForm({
      character_a_version_id: relationship.character_a_version_id,
      character_b_version_id: relationship.character_b_version_id,
      title: relationship.title || "",
      notes: relationship.notes || "",
      perspectives: structuredClone(relationship.perspectives || []),
    });
    setCreating(true);
  }

  function updateForm<K extends keyof typeof form>(
    key: K,
    value: (typeof form)[K],
  ) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function initialisePerspectives(a: string, b: string) {
    if (!a || !b || a === b) {
      updateForm("perspectives", []);
      return;
    }

    updateForm("perspectives", [
      emptyPerspective(a, b),
      emptyPerspective(b, a),
    ]);
  }

  function updatePerspective(
    index: number,
    changes: Partial<Perspective>,
  ) {
    setForm((current) => ({
      ...current,
      perspectives: current.perspectives.map((item, i) =>
        i === index ? { ...item, ...changes } : item,
      ),
    }));
  }

  function updateStrand(
    perspectiveIndex: number,
    strandIndex: number,
    changes: Partial<Strand>,
  ) {
    setForm((current) => ({
      ...current,
      perspectives: current.perspectives.map((perspective, p) =>
        p !== perspectiveIndex
          ? perspective
          : {
              ...perspective,
              strands: perspective.strands.map((strand, s) =>
                s === strandIndex
                  ? { ...strand, ...changes }
                  : strand,
              ),
            },
      ),
    }));
  }

  function addStrand(perspectiveIndex: number) {
    setForm((current) => ({
      ...current,
      perspectives: current.perspectives.map((perspective, index) =>
        index === perspectiveIndex
          ? {
              ...perspective,
              strands: [...perspective.strands, emptyStrand()],
            }
          : perspective,
      ),
    }));
  }

  function removeStrand(
    perspectiveIndex: number,
    strandIndex: number,
  ) {
    setForm((current) => ({
      ...current,
      perspectives: current.perspectives.map((perspective, index) =>
        index === perspectiveIndex
          ? {
              ...perspective,
              strands: perspective.strands.filter(
                (_, i) => i !== strandIndex,
              ),
            }
          : perspective,
      ),
    }));
  }

  async function saveRelationship() {
    if (!universeId) {
      setError("Choose a universe first.");
      return;
    }

    if (
      !form.character_a_version_id ||
      !form.character_b_version_id ||
      form.character_a_version_id === form.character_b_version_id
    ) {
      setError("Choose two different characters.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      const payload = {
        universe_id: universeId,
        character_a_version_id: form.character_a_version_id,
        character_b_version_id: form.character_b_version_id,
        title: form.title.trim() || null,
        notes: form.notes.trim() || null,
        perspectives: form.perspectives,
      };

      if (editing) {
        await api(`/admin/api/relationships/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      } else {
        await api("/admin/api/relationships", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }

      setCreating(false);
      setEditing(null);
      await loadRelationships();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save relationship.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function deleteRelationship(relationship: Relationship) {
    const a = characterName(relationship.character_a_version_id);
    const b = characterName(relationship.character_b_version_id);

    if (!window.confirm(`Delete the relationship between ${a} and ${b}?`)) {
      return;
    }

    try {
      await api(`/admin/api/relationships/${relationship.id}`, {
        method: "DELETE",
      });
      await loadRelationships();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not delete relationship.",
      );
    }
  }

  function strandCount(relationship: Relationship) {
    return (
      relationship.perspectives?.reduce(
        (total, perspective) => total + (perspective.strands?.length || 0),
        0,
      ) || 0
    );
  }

  if (loading) {
    return (
      <div className="relationships-workspace">
        <p className="relationships-loading">Loading relationships…</p>
      </div>
    );
  }

  return (
    <div className="relationships-workspace">
      <header className="relationships-header">
        <div>
          <span className="relationships-eyebrow">UNIVERSE DATABASE</span>
          <h1>Relationships</h1>
          <p>
            Connections, perspectives and the complicated things between
            people.
          </p>
        </div>

        <button
          className="relationship-primary-button"
          onClick={startCreate}
          disabled={!universeId}
        >
          + New relationship
        </button>
      </header>

      {error && (
        <div className="relationship-error" role="alert">
          {error}
          <button onClick={() => setError("")}>Dismiss</button>
        </div>
      )}

      <section className="relationships-toolbar">
        <label>
          <span>Universe</span>
          <select
            value={universeId}
            onChange={(event) => setUniverseId(event.target.value)}
          >
            {universes.map((universe) => (
              <option key={universe.id} value={universe.id}>
                {universe.title}
              </option>
            ))}
          </select>
        </label>

        <label className="relationship-search">
          <span>Search</span>
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Find a character or relationship…"
          />
        </label>

        <label>
          <span>Status</span>
          <select
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          >
            <option value="all">All relationships</option>
            <option value="active">Has active strands</option>
            <option value="ended">All strands ended</option>
          </select>
        </label>
      </section>

      <div className="relationships-summary">
        <span>
          <strong>{relationships.length}</strong> connections
        </span>
        <span>
          <strong>
            {relationships.reduce(
              (total, item) => total + strandCount(item),
              0,
            )}
          </strong>{" "}
          relationship strands
        </span>
      </div>

      <section className="relationships-list">
        {!filteredRelationships.length ? (
          <div className="relationships-empty">
            <span className="relationships-empty-mark">✳</span>
            <h2>No relationships here yet</h2>
            <p>
              Create a connection between two characters to start building
              their relationship histories.
            </p>
            <button
              className="relationship-primary-button"
              onClick={startCreate}
            >
              Create the first relationship
            </button>
          </div>
        ) : (
          filteredRelationships.map((relationship) => (
            <article className="relationship-card" key={relationship.id}>
              <div className="relationship-card-main">
                <div className="relationship-character-pair">
                  <span>{characterName(relationship.character_a_version_id)}</span>
                  <span className="relationship-connector">↔</span>
                  <span>{characterName(relationship.character_b_version_id)}</span>
                </div>

                {relationship.title && (
                  <h3>{relationship.title}</h3>
                )}

                {relationship.notes && (
                  <p className="relationship-card-notes">
                    {relationship.notes}
                  </p>
                )}

                <div className="relationship-card-meta">
                  <span>
                    {relationship.perspectives?.length || 0} perspectives
                  </span>
                  <span>{strandCount(relationship)} strands</span>
                </div>

                <div className="relationship-strand-preview">
                  {relationship.perspectives?.flatMap((perspective) =>
                    perspective.strands?.map((strand, index) => (
                      <span
                        className={`relationship-strand-chip ${
                          strand.status === "ended" ? "is-ended" : ""
                        }`}
                        key={`${perspective.id || perspective.perspective_character_version_id}-${index}`}
                      >
                        <i style={{ background: strand.color || "#82917a" }} />
                        {strand.custom_label || strand.relationship_type}
                      </span>
                    )),
                  )}
                </div>
              </div>

              <div className="relationship-card-actions">
                <button onClick={() => startEdit(relationship)}>
                  Edit
                </button>
                <button
                  className="relationship-delete-button"
                  onClick={() => void deleteRelationship(relationship)}
                >
                  Delete
                </button>
              </div>
            </article>
          ))
        )}
      </section>

      {creating && (
        <div
          className="relationship-modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) {
              setCreating(false);
            }
          }}
        >
          <section
            className="relationship-editor"
            role="dialog"
            aria-modal="true"
            aria-labelledby="relationship-editor-title"
          >
            <header className="relationship-editor-header">
              <div>
                <span className="relationships-eyebrow">
                  {editing ? "EDIT CONNECTION" : "NEW CONNECTION"}
                </span>
                <h2 id="relationship-editor-title">
                  {editing ? "Relationship details" : "Bring two characters together"}
                </h2>
              </div>
              <button
                className="relationship-close-button"
                onClick={() => setCreating(false)}
                disabled={saving}
                aria-label="Close editor"
              >
                ×
              </button>
            </header>

            <div className="relationship-editor-body">
              <section className="relationship-form-section">
                <h3>The connection</h3>

                <div className="relationship-two-column">
                  <label>
                    <span>First character</span>
                    <select
                      value={form.character_a_version_id}
                      disabled={!!editing}
                      onChange={(event) => {
                        const a = event.target.value;
                        updateForm("character_a_version_id", a);
                        initialisePerspectives(
                          a,
                          form.character_b_version_id,
                        );
                      }}
                    >
                      <option value="">Choose character…</option>
                      {universeVersions.map((version) => (
                        <option key={version.id} value={version.id}>
                          {characterName(version.id)}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label>
                    <span>Second character</span>
                    <select
                      value={form.character_b_version_id}
                      disabled={!!editing}
                      onChange={(event) => {
                        const b = event.target.value;
                        updateForm("character_b_version_id", b);
                        initialisePerspectives(
                          form.character_a_version_id,
                          b,
                        );
                      }}
                    >
                      <option value="">Choose character…</option>
                      {universeVersions
                        .filter(
                          (version) =>
                            version.id !== form.character_a_version_id,
                        )
                        .map((version) => (
                          <option key={version.id} value={version.id}>
                            {characterName(version.id)}
                          </option>
                        ))}
                    </select>
                  </label>
                </div>

                <label>
                  <span>Connection title <small>(optional)</small></span>
                  <input
                    value={form.title}
                    onChange={(event) =>
                      updateForm("title", event.target.value)
                    }
                    placeholder="e.g. An uneasy alliance"
                  />
                </label>

                <label>
                  <span>General notes</span>
                  <textarea
                    value={form.notes}
                    onChange={(event) =>
                      updateForm("notes", event.target.value)
                    }
                    rows={3}
                    placeholder="Notes about the connection as a whole…"
                  />
                </label>
              </section>

              {form.perspectives.length > 0 && (
                <section className="relationship-form-section">
                  <h3>Character perspectives</h3>
                  <p className="relationship-section-help">
                    Each character can have their own account of the
                    relationship. These perspectives do not have to agree.
                  </p>

                  {form.perspectives.map((perspective, perspectiveIndex) => (
                    <div
                      className="relationship-perspective"
                      key={perspective.perspective_character_version_id}
                    >
                      <header>
                        <div>
                          <span className="relationships-eyebrow">
                            PERSPECTIVE OF
                          </span>
                          <h4>
                            {characterName(
                              perspective.perspective_character_version_id,
                            )}
                          </h4>
                        </div>
                      </header>

                      <label>
                        <span>Perspective arrangement</span>
                        <select
                          value={perspective.perspective_mode}
                          onChange={(event) =>
                            updatePerspective(perspectiveIndex, {
                              perspective_mode: event.target.value as
                                | "independent"
                                | "paired",
                            })
                          }
                        >
                          <option value="independent">
                            Independent perspective
                          </option>
                          <option value="paired">
                            Paired perspective
                          </option>
                        </select>
                      </label>

                      <label>
                        <span>Private perspective notes</span>
                        <textarea
                          rows={3}
                          value={perspective.notes}
                          onChange={(event) =>
                            updatePerspective(perspectiveIndex, {
                              notes: event.target.value,
                            })
                          }
                          placeholder="How does this character understand the relationship?"
                        />
                      </label>

                      <div className="relationship-strands-heading">
                        <div>
                          <h4>Relationship strands</h4>
                          <p>
                            Several feelings or dynamics can coexist.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => addStrand(perspectiveIndex)}
                        >
                          + Add strand
                        </button>
                      </div>

                      {perspective.strands.map((strand, strandIndex) => (
                        <div
                          className="relationship-strand-editor"
                          key={strand.id || strandIndex}
                        >
                          <div className="relationship-strand-editor-top">
                            <strong>Strand {strandIndex + 1}</strong>
                            <button
                              type="button"
                              className="relationship-delete-button"
                              onClick={() =>
                                removeStrand(perspectiveIndex, strandIndex)
                              }
                            >
                              Remove
                            </button>
                          </div>

                          <div className="relationship-two-column">
                            <label>
                              <span>Relationship type</span>
                              <select
                                value={strand.relationship_type}
                                onChange={(event) =>
                                  updateStrand(
                                    perspectiveIndex,
                                    strandIndex,
                                    { relationship_type: event.target.value },
                                  )
                                }
                              >
                                <option value="family">Family</option>
                                <option value="romantic">Romantic</option>
                                <option value="friendship">Friendship</option>
                                <option value="conflict">Conflict</option>
                                <option value="professional">Professional</option>
                                <option value="other">Other</option>
                                <option value="custom">Custom</option>
                              </select>
                            </label>

                            <label>
                              <span>Custom label</span>
                              <input
                                value={strand.custom_label}
                                onChange={(event) =>
                                  updateStrand(
                                    perspectiveIndex,
                                    strandIndex,
                                    { custom_label: event.target.value },
                                  )
                                }
                                placeholder="Optional label"
                              />
                            </label>
                          </div>

                          <div className="relationship-two-column">
                            <label>
                              <span>Colour</span>
                              <div className="relationship-colour-input">
                                <input
                                  type="color"
                                  value={strand.color || "#82917a"}
                                  onChange={(event) =>
                                    updateStrand(
                                      perspectiveIndex,
                                      strandIndex,
                                      { color: event.target.value },
                                    )
                                  }
                                />
                                <span>{strand.color}</span>
                              </div>
                            </label>

                            <label>
                              <span>Intensity</span>
                              <select
                                value={strand.intensity ?? ""}
                                onChange={(event) =>
                                  updateStrand(
                                    perspectiveIndex,
                                    strandIndex,
                                    {
                                      intensity: event.target.value
                                        ? Number(event.target.value)
                                        : null,
                                    },
                                  )
                                }
                              >
                                <option value="">Unspecified</option>
                                <option value="0">0 — None</option>
                                <option value="25">25 — Low</option>
                                <option value="50">50 — Moderate</option>
                                <option value="75">75 — Strong</option>
                                <option value="100">100 — Intense</option>
                              </select>
                            </label>
                          </div>

                          <div className="relationship-two-column">
                            <label>
                              <span>Status</span>
                              <select
                                value={strand.status}
                                onChange={(event) =>
                                  updateStrand(
                                    perspectiveIndex,
                                    strandIndex,
                                    {
                                      status: event.target.value as
                                        | "active"
                                        | "ended",
                                    },
                                  )
                                }
                              >
                                <option value="active">Active</option>
                                <option value="ended">Ended</option>
                              </select>
                            </label>

                            <label>
                              <span>Visibility</span>
                              <select
                                value={strand.visibility}
                                onChange={(event) =>
                                  updateStrand(
                                    perspectiveIndex,
                                    strandIndex,
                                    {
                                      visibility: event.target.value as
                                        | "private"
                                        | "public",
                                    },
                                  )
                                }
                              >
                                <option value="public">Public</option>
                                <option value="private">Private</option>
                              </select>
                            </label>
                          </div>

                          <label>
                            <span>Description</span>
                            <textarea
                              rows={3}
                              value={strand.description}
                              onChange={(event) =>
                                updateStrand(
                                  perspectiveIndex,
                                  strandIndex,
                                  { description: event.target.value },
                                )
                              }
                              placeholder="Describe this particular strand…"
                            />
                          </label>
                        </div>
                      ))}
                    </div>
                  ))}
                </section>
              )}
            </div>

            <footer className="relationship-editor-footer">
              <button
                className="relationship-secondary-button"
                onClick={() => setCreating(false)}
                disabled={saving}
              >
                Cancel
              </button>
              <button
                className="relationship-primary-button"
                onClick={() => void saveRelationship()}
                disabled={saving}
              >
                {saving ? "Saving…" : editing ? "Save changes" : "Create relationship"}
              </button>
            </footer>
          </section>
        </div>
      )}
    </div>
  );
}
