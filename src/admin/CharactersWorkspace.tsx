
import { useEffect, useMemo, useState, type FormEvent } from "react";
import "./characters.css";

type RecordStatus = "draft" | "ready" | "published" | "archived";
type Visibility = "private" | "unlisted" | "public";

type Character = {
  id: string;
  title: string;
  slug: string | null;
  status: RecordStatus;
  visibility: Visibility;
  summary: string | null;
  canonical_name: string;
  aliases_json: string;
  identity_notes: string | null;
  version_count: number;
};

type CharacterVersion = {
  id: string;
  title: string;
  status: RecordStatus;
  visibility: Visibility;
  version_name: string | null;
  summary: string | null;
  biography: string | null;
  appearance_json: string;
  dossier_settings_json: string;
  continuity_notes: string | null;
  is_primary: number;
  character_id: string;
  universe_id: string;
  universe_title: string;
};

type Universe = {
  id: string;
  title: string;
  status: RecordStatus;
};

type CharacterForm = {
  canonical_name: string;
  aliases: string;
  identity_notes: string;
  summary: string;
  status: RecordStatus;
  visibility: Visibility;
};

type VersionForm = {
  universe_id: string;
  version_name: string;
  summary: string;
  biography: string;
  appearance: string;
  profile_picture_url: string;
  continuity_notes: string;
  status: RecordStatus;
  visibility: Visibility;
  is_primary: boolean;
};

type AppearanceData = Record<string, unknown>;

const emptyCharacter: CharacterForm = {
  canonical_name: "",
  aliases: "",
  identity_notes: "",
  summary: "",
  status: "draft",
  visibility: "private",
};

const emptyVersion: VersionForm = {
  universe_id: "",
  version_name: "",
  summary: "",
  biography: "",
  appearance: "",
  profile_picture_url: "",
  continuity_notes: "",
  status: "draft",
  visibility: "private",
  is_primary: false,
};

const statusLabels: Record<RecordStatus, string> = {
  draft: "Draft",
  ready: "Ready to publish",
  published: "Published",
  archived: "Archived",
};

function parseAliases(value: string): string[] {
  return value
    .split(/[\n,]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function appearanceObject(value: string): AppearanceData {
  try {
    const parsed: unknown = JSON.parse(value || "{}");

    if (
      parsed !== null &&
      typeof parsed === "object" &&
      !Array.isArray(parsed)
    ) {
      return parsed as AppearanceData;
    }

    return {};
  } catch {
    return {};
  }
}

function appearanceText(value: string): string {
  try {
    const parsed = JSON.parse(value);

    if (typeof parsed?.description === "string") {
      return parsed.description;
    }

    return value === "{}" ? "" : JSON.stringify(parsed, null, 2);
  } catch {
    return "";
  }
}

function profilePictureUrl(value: string): string {
  const appearance = appearanceObject(value);

  const primary = appearance.profile_picture_url;
  const legacy = appearance.profilePictureUrl;

  if (typeof primary === "string") return primary;
  if (typeof legacy === "string") return legacy;

  return "";
}

function isValidImageUrl(value: string): boolean {
  if (!value.trim()) return true;

  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

function errorMessage(data: { message?: string }, fallback: string) {
  return data.message || fallback;
}

export default function CharactersWorkspace() {
  const [characters, setCharacters] = useState<Character[]>([]);
  const [universes, setUniverses] = useState<Universe[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingCharacter, setEditingCharacter] = useState<Character | null>(null);
  const [versions, setVersions] = useState<CharacterVersion[]>([]);
  const [selectedVersionId, setSelectedVersionId] = useState("");
  const [characterForm, setCharacterForm] =
    useState<CharacterForm>(emptyCharacter);
  const [versionForm, setVersionForm] =
    useState<VersionForm>(emptyVersion);

  const [appearanceMetadata, setAppearanceMetadata] =
    useState<AppearanceData>({});

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [message, setMessage] = useState("");

  async function loadCharacters() {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/admin/api/characters");
      const data = await response.json() as {
        status?: string;
        characters?: Character[];
        message?: string;
      };

      if (!response.ok || data.status !== "online") {
        throw new Error(errorMessage(data, "The character directory could not be loaded."));
      }

      setCharacters(Array.isArray(data.characters) ? data.characters : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The character directory could not be loaded.");
    } finally {
      setLoading(false);
    }
  }

  async function loadUniverses() {
    try {
      const response = await fetch("/admin/api/universes");
      const data = await response.json() as {
        status?: string;
        universes?: Universe[];
      };

      if (response.ok && data.status === "online") {
        setUniverses(Array.isArray(data.universes) ? data.universes : []);
      }
    } catch {
      // The character directory remains usable if universe loading fails.
    }
  }

  useEffect(() => {
    void loadCharacters();
    void loadUniverses();
  }, []);

  const filteredCharacters = useMemo(() => {
    const query = search.trim().toLowerCase();

    return characters.filter((character) => {
      const matchesStatus =
        statusFilter === "all" || character.status === statusFilter;

      const searchable = [
        character.canonical_name,
        character.title,
        character.slug,
        character.summary,
        character.identity_notes,
        character.aliases_json,
      ].filter(Boolean).join(" ").toLowerCase();

      return matchesStatus && (!query || searchable.includes(query));
    });
  }, [characters, search, statusFilter]);

  function closeEditor() {
    if (saving) return;
    setEditorOpen(false);
    setEditingCharacter(null);
    setVersions([]);
    setSelectedVersionId("");
    setAppearanceMetadata({});
    setFormError("");
  }

  function openCreateEditor() {
    setEditingCharacter(null);
    setVersions([]);
    setSelectedVersionId("");
    setCharacterForm(emptyCharacter);
    setVersionForm(emptyVersion);
    setAppearanceMetadata({});
    setFormError("");
    setMessage("");
    setEditorOpen(true);
  }

  async function openEditEditor(character: Character) {
    setFormError("");
    setMessage("");
    setEditingCharacter(character);
    setEditorOpen(true);
    setSelectedVersionId("");
    setVersions([]);
    setVersionForm(emptyVersion);
    setAppearanceMetadata({});

    try {
      const response = await fetch(
        `/admin/api/characters/${encodeURIComponent(character.id)}`
      );
      const data = await response.json() as {
        status?: string;
        character?: Character;
        versions?: CharacterVersion[];
        message?: string;
      };

      if (!response.ok || !data.character) {
        throw new Error(errorMessage(data, "The character could not be opened."));
      }

      const record = data.character;

      setEditingCharacter(record);
      setCharacterForm({
        canonical_name: record.canonical_name || record.title || "",
        aliases: (() => {
          try {
            const parsed = JSON.parse(record.aliases_json || "[]");
            return Array.isArray(parsed) ? parsed.join(", ") : "";
          } catch {
            return "";
          }
        })(),
        identity_notes: record.identity_notes || "",
        summary: record.summary || "",
        status: record.status || "draft",
        visibility: record.visibility || "private",
      });

      const loadedVersions = Array.isArray(data.versions) ? data.versions : [];
      setVersions(loadedVersions);

      const primary = loadedVersions.find((version) => version.is_primary);
      if (primary) {
        selectVersion(primary);
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "The character could not be opened.");
    }
  }

  function selectVersion(version: CharacterVersion) {
    const appearance = appearanceObject(version.appearance_json || "{}");

    setSelectedVersionId(version.id);
    setAppearanceMetadata(appearance);

    setVersionForm({
      universe_id: version.universe_id,
      version_name: version.version_name || "",
      summary: version.summary || "",
      biography: version.biography || "",
      appearance: appearanceText(version.appearance_json || "{}"),
      profile_picture_url: profilePictureUrl(version.appearance_json || "{}"),
      continuity_notes: version.continuity_notes || "",
      status: version.status || "draft",
      visibility: version.visibility || "private",
      is_primary: Boolean(version.is_primary),
    });
  }

  function startNewVersion() {
    setSelectedVersionId("");
    setVersionForm(emptyVersion);
    setAppearanceMetadata({});
    setFormError("");
  }

  async function saveCharacter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");

    if (!characterForm.canonical_name.trim()) {
      setFormError("Please give this character a name.");
      return;
    }

    if (
      characterForm.status === "published" &&
      characterForm.visibility === "private"
    ) {
      setFormError("A published character must be public or unlisted.");
      return;
    }

    const hasVersion =
      Boolean(versionForm.universe_id) ||
      Boolean(selectedVersionId);

    if (hasVersion && !versionForm.universe_id) {
      setFormError("Choose a universe for this character version.");
      return;
    }

    if (
      hasVersion &&
      versionForm.status === "published" &&
      versionForm.visibility === "private"
    ) {
      setFormError("A published version must be public or unlisted.");
      return;
    }

    if (
      hasVersion &&
      !isValidImageUrl(versionForm.profile_picture_url)
    ) {
      setFormError("The primary portrait must use a valid HTTP or HTTPS image URL.");
      return;
    }

    setSaving(true);

    const characterPayload = {
      canonical_name: characterForm.canonical_name.trim(),
      aliases: parseAliases(characterForm.aliases),
      identity_notes: characterForm.identity_notes.trim(),
      summary: characterForm.summary.trim(),
      status: characterForm.status,
      visibility: characterForm.visibility,
    };

    const updatedAppearance: AppearanceData = {
      ...appearanceMetadata,
      description: versionForm.appearance,
    };

    const portraitUrl = versionForm.profile_picture_url.trim();

    if (portraitUrl) {
      updatedAppearance.profile_picture_url = portraitUrl;
    } else {
      delete updatedAppearance.profile_picture_url;
    }

    // Remove the old alternative spelling so there is one consistent field.
    delete updatedAppearance.profilePictureUrl;

    const versionPayload = {
      universe_id: versionForm.universe_id,
      version_name: versionForm.version_name.trim(),
      summary: versionForm.summary.trim(),
      biography: versionForm.biography,
      appearance: updatedAppearance,
      dossier_settings: {},
      continuity_notes: versionForm.continuity_notes,
      status: versionForm.status,
      visibility: versionForm.visibility,
      is_primary: versionForm.is_primary,
    };

    try {
      let characterId = editingCharacter?.id;
      let createdNewCharacter = false;

      if (characterId) {
        const response = await fetch(
          `/admin/api/characters/${encodeURIComponent(characterId)}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(characterPayload),
          }
        );

        const data = await response.json() as {
          status?: string;
          message?: string;
        };

        if (!response.ok || data.status !== "updated") {
          throw new Error(errorMessage(data, "The character details could not be saved."));
        }
      } else {
        const response = await fetch("/admin/api/characters", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(characterPayload),
        });

        const data = await response.json() as {
          status?: string;
          character?: Character;
          message?: string;
        };

        if (!response.ok || !data.character) {
          throw new Error(errorMessage(data, "The character could not be created."));
        }

        characterId = data.character.id;
        setEditingCharacter(data.character);
        createdNewCharacter = true;
      }

      if (hasVersion && characterId) {
        const isEditingVersion = Boolean(selectedVersionId);
        const url = isEditingVersion
          ? `/admin/api/characters/${encodeURIComponent(characterId)}/versions/${encodeURIComponent(selectedVersionId)}`
          : `/admin/api/characters/${encodeURIComponent(characterId)}/versions`;

        const response = await fetch(url, {
          method: isEditingVersion ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(versionPayload),
        });

        const data = await response.json() as {
          status?: string;
          message?: string;
        };

        const expectedStatus = isEditingVersion ? "updated" : "created";

        if (!response.ok || data.status !== expectedStatus) {
          throw new Error(
            errorMessage(
              data,
              createdNewCharacter
                ? "The character was created, but its universe version could not be saved."
                : "The universe version could not be saved."
            )
          );
        }
      }

      setEditorOpen(false);
      setEditingCharacter(null);
      setAppearanceMetadata({});
      setMessage(
        createdNewCharacter
          ? "Your character has been created."
          : "Your character has been updated."
      );

      await loadCharacters();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "The character could not be saved.");
      await loadCharacters();
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="characters-workspace">
      <header className="characters-heading">
        <div>
          <span className="admin-eyebrow">YOUR PEOPLE & THEIR STORIES</span>
          <h1>Characters</h1>
          <p>
            Keep track of the people who inhabit your worlds, from their
            shared identities to the lives they lead in each universe.
          </p>
        </div>

        <button
          type="button"
          className="universe-primary-button"
          onClick={openCreateEditor}
        >
          ＋ Create character
        </button>
      </header>

      <div className="characters-summary">
        <div>
          <strong>{characters.length}</strong>
          <span>Total characters</span>
        </div>
        <div>
          <strong>{characters.filter((item) => item.status === "published").length}</strong>
          <span>Published</span>
        </div>
        <div>
          <strong>{characters.filter((item) => item.status === "draft").length}</strong>
          <span>In progress</span>
        </div>
      </div>

      <div className="characters-toolbar">
        <label className="characters-search">
          <span aria-hidden="true">⌕</span>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search names, aliases and notes..."
            aria-label="Search characters"
          />
        </label>

        <label className="characters-filter">
          <span>Show</span>
          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            aria-label="Filter characters by status"
          >
            <option value="all">All statuses</option>
            <option value="draft">Draft</option>
            <option value="ready">Ready to publish</option>
            <option value="published">Published</option>
            <option value="archived">Archived</option>
          </select>
        </label>
      </div>

      {message && <div className="universe-message" role="status">{message}</div>}

      {error && (
        <div className="universe-error" role="alert">
          {error}
          <button type="button" onClick={() => void loadCharacters()}>Try again</button>
        </div>
      )}

      {loading ? (
        <div className="universe-empty-state">
          <span className="universe-empty-symbol">✧</span>
          <h2>Gathering your characters...</h2>
          <p>The directory is being opened.</p>
        </div>
      ) : filteredCharacters.length ? (
        <div className="characters-list">
          {filteredCharacters.map((character) => (
            <article className="characters-card" key={character.id}>
              <div className="characters-card-symbol" aria-hidden="true">♙</div>
              <div className="characters-card-copy">
                <div className="characters-card-meta">
                  <span className={`universe-status universe-status--${character.status}`}>
                    {statusLabels[character.status] || character.status}
                  </span>
                  <span>{character.version_count} {character.version_count === 1 ? "universe version" : "universe versions"}</span>
                </div>
                <h2>{character.canonical_name || character.title}</h2>
                {character.summary && <p>{character.summary}</p>}
                <span className="characters-card-aliases">
                  {(() => {
                    try {
                      const aliases = JSON.parse(character.aliases_json || "[]");
                      return Array.isArray(aliases) && aliases.length
                        ? `Also known as ${aliases.join(", ")}`
                        : "";
                    } catch {
                      return "";
                    }
                  })()}
                </span>
              </div>
              <button
                type="button"
                className="universe-edit-button"
                onClick={() => void openEditEditor(character)}
              >
                Edit
              </button>
            </article>
          ))}
        </div>
      ) : (
        <div className="universe-empty-state">
          <span className="universe-empty-symbol">♙</span>
          <h2>{characters.length ? "No matching characters" : "A cast waiting to be created."}</h2>
          <p>
            {characters.length
              ? "Try another search or change the status filter."
              : "Give your first character a name. Their story can take shape from there."}
          </p>
          {!characters.length && (
            <button
              type="button"
              className="universe-primary-button"
              onClick={openCreateEditor}
            >
              ＋ Create your first character
            </button>
          )}
        </div>
      )}

      {editorOpen && (
        <div className="universe-modal-backdrop">
          <section
            className="universe-editor characters-editor"
            role="dialog"
            aria-modal="true"
            aria-labelledby="character-editor-title"
          >
            <header className="universe-editor-header">
              <div>
                <span className="admin-eyebrow">
                  {editingCharacter ? "CHARACTER RECORD" : "A NEW CHARACTER"}
                </span>
                <h2 id="character-editor-title">
                  {editingCharacter ? "Edit character" : "Create a character"}
                </h2>
                <p>Identity belongs here. Each universe can give them a different life.</p>
              </div>
              <button
                type="button"
                className="universe-close-button"
                onClick={closeEditor}
                disabled={saving}
                aria-label="Close editor"
              >
                ×
              </button>
            </header>

            <form className="universe-form" onSubmit={saveCharacter}>
              <div className="characters-editor-section">
                <span className="admin-eyebrow">01 / SHARED IDENTITY</span>
                <h3>Character details</h3>

                <label className="universe-field">
                  <span>Canonical name <span aria-hidden="true">*</span></span>
                  <input
                    autoFocus
                    required
                    value={characterForm.canonical_name}
                    onChange={(event) => setCharacterForm((current) => ({
                      ...current,
                      canonical_name: event.target.value,
                    }))}
                    placeholder="Their full or primary name"
                  />
                </label>

                <label className="universe-field">
                  <span>Aliases</span>
                  <textarea
                    rows={2}
                    value={characterForm.aliases}
                    onChange={(event) => setCharacterForm((current) => ({
                      ...current,
                      aliases: event.target.value,
                    }))}
                    placeholder="Separate aliases with commas or new lines"
                  />
                </label>

                <label className="universe-field">
                  <span>Identity notes</span>
                  <textarea
                    rows={3}
                    value={characterForm.identity_notes}
                    onChange={(event) => setCharacterForm((current) => ({
                      ...current,
                      identity_notes: event.target.value,
                    }))}
                    placeholder="Notes that apply to this character across their universes..."
                  />
                </label>

                <label className="universe-field">
                  <span>General summary</span>
                  <textarea
                    rows={3}
                    value={characterForm.summary}
                    onChange={(event) => setCharacterForm((current) => ({
                      ...current,
                      summary: event.target.value,
                    }))}
                    placeholder="A short introduction to this character..."
                  />
                </label>

                <div className="universe-form-row">
                  <label className="universe-field">
                    <span>Publishing status</span>
                    <select
                      value={characterForm.status}
                      onChange={(event) => setCharacterForm((current) => ({
                        ...current,
                        status: event.target.value as RecordStatus,
                      }))}
                    >
                      <option value="draft">Draft</option>
                      <option value="ready">Ready to publish</option>
                      <option value="published">Published</option>
                      <option value="archived">Archived</option>
                    </select>
                  </label>

                  <label className="universe-field">
                    <span>Visibility</span>
                    <select
                      value={characterForm.visibility}
                      onChange={(event) => setCharacterForm((current) => ({
                        ...current,
                        visibility: event.target.value as Visibility,
                      }))}
                    >
                      <option value="private">Private</option>
                      <option value="unlisted">Unlisted</option>
                      <option value="public">Public</option>
                    </select>
                  </label>
                </div>
              </div>

              <div className="characters-editor-section">
                <div className="characters-version-heading">
                  <div>
                    <span className="admin-eyebrow">02 / UNIVERSE-SPECIFIC</span>
                    <h3>Character versions</h3>
                  </div>
                  {editingCharacter && (
                    <button
                      type="button"
                      className="universe-edit-button"
                      onClick={startNewVersion}
                    >
                      ＋ New version
                    </button>
                  )}
                </div>

                {versions.length > 0 && (
                  <label className="universe-field">
                    <span>Existing versions</span>
                    <select
                      value={selectedVersionId}
                      onChange={(event) => {
                        const version = versions.find((item) => item.id === event.target.value);
                        if (version) selectVersion(version);
                        else startNewVersion();
                      }}
                    >
                      <option value="">Create a new version...</option>
                      {versions.map((version) => (
                        <option key={version.id} value={version.id}>
                          {version.universe_title}{version.version_name ? ` — ${version.version_name}` : ""}
                          {version.is_primary ? " (Primary)" : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <p className="characters-version-note">
                  A character can have one version in each universe. Their
                  biography, appearance and continuity can differ between worlds.
                </p>

                <label className="universe-field">
                  <span>Universe</span>
                  <select
                    value={versionForm.universe_id}
                    disabled={Boolean(selectedVersionId)}
                    onChange={(event) => setVersionForm((current) => ({
                      ...current,
                      universe_id: event.target.value,
                    }))}
                  >
                    <option value="">No universe version yet</option>
                    {universes.map((universe) => (
                      <option key={universe.id} value={universe.id}>
                        {universe.title}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="universe-field">
                  <span>Version name</span>
                  <input
                    value={versionForm.version_name}
                    onChange={(event) => setVersionForm((current) => ({
                      ...current,
                      version_name: event.target.value,
                    }))}
                    placeholder="Optional, e.g. 1899 / Modern AU"
                  />
                </label>

                <label className="universe-field">
                  <span>Version summary</span>
                  <textarea
                    rows={2}
                    value={versionForm.summary}
                    onChange={(event) => setVersionForm((current) => ({
                      ...current,
                      summary: event.target.value,
                    }))}
                    placeholder="A short introduction to this version..."
                  />
                </label>

                <label className="universe-field">
                  <span>Biography</span>
                  <textarea
                    rows={6}
                    value={versionForm.biography}
                    onChange={(event) => setVersionForm((current) => ({
                      ...current,
                      biography: event.target.value,
                    }))}
                    placeholder="Their history, background and story in this universe..."
                  />
                </label>

                <label className="universe-field">
                  <span>Appearance details</span>
                  <textarea
                    rows={4}
                    value={versionForm.appearance}
                    onChange={(event) => setVersionForm((current) => ({
                      ...current,
                      appearance: event.target.value,
                    }))}
                    placeholder="Physical appearance, clothing, distinguishing details..."
                  />
                </label>

                <div className="characters-portrait-field">
                  <label className="universe-field">
                    <span>Primary portrait</span>
                    <input
                      type="url"
                      inputMode="url"
                      value={versionForm.profile_picture_url}
                      onChange={(event) => setVersionForm((current) => ({
                        ...current,
                        profile_picture_url: event.target.value,
                      }))}
                      placeholder="https://example.com/character-portrait.jpg"
                    />
                    <small>
                      This image represents this character in this universe.
                      It will eventually be reused across their dossier,
                      relationship web and timeline appearances.
                    </small>
                  </label>

                  {versionForm.profile_picture_url.trim() && (
                    <div className="characters-portrait-preview">
                      <img
                        src={versionForm.profile_picture_url.trim()}
                        alt={`Primary portrait preview for ${characterForm.canonical_name || "this character"}`}
                        loading="lazy"
                      />
                      <span>Primary portrait preview</span>
                    </div>
                  )}

                  {!versionForm.profile_picture_url.trim() && (
                    <div className="characters-portrait-empty">
                      <span aria-hidden="true">♙</span>
                      <span>No primary portrait selected</span>
                    </div>
                  )}
                </div>

                <label className="universe-field">
                  <span>Continuity notes</span>
                  <textarea
                    rows={3}
                    value={versionForm.continuity_notes}
                    onChange={(event) => setVersionForm((current) => ({
                      ...current,
                      continuity_notes: event.target.value,
                    }))}
                    placeholder="Private notes to help keep this version consistent..."
                  />
                </label>

                <div className="universe-form-row">
                  <label className="universe-field">
                    <span>Version status</span>
                    <select
                      value={versionForm.status}
                      onChange={(event) => setVersionForm((current) => ({
                        ...current,
                        status: event.target.value as RecordStatus,
                      }))}
                    >
                      <option value="draft">Draft</option>
                      <option value="ready">Ready to publish</option>
                      <option value="published">Published</option>
                      <option value="archived">Archived</option>
                    </select>
                  </label>

                  <label className="universe-field">
                    <span>Version visibility</span>
                    <select
                      value={versionForm.visibility}
                      onChange={(event) => setVersionForm((current) => ({
                        ...current,
                        visibility: event.target.value as Visibility,
                      }))}
                    >
                      <option value="private">Private</option>
                      <option value="unlisted">Unlisted</option>
                      <option value="public">Public</option>
                    </select>
                  </label>
                </div>

                <label className="characters-primary-toggle">
                  <input
                    type="checkbox"
                    checked={versionForm.is_primary}
                    onChange={(event) => setVersionForm((current) => ({
                      ...current,
                      is_primary: event.target.checked,
                    }))}
                  />
                  <span>Make this the primary character version</span>
                </label>
              </div>

              {formError && <div className="universe-error" role="alert">{formError}</div>}

              <footer className="universe-form-actions">
                <button
                  type="button"
                  className="universe-cancel-button"
                  onClick={closeEditor}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="universe-primary-button"
                  disabled={saving}
                >
                  {saving
                    ? "Saving..."
                    : editingCharacter
                      ? "Save character"
                      : "Create character"}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </section>
  );
}

