
import { useEffect, useMemo, useState } from "react";
import "./admin.css";
import "./universes.css";
import CharactersWorkspace from "./CharactersWorkspace";
import RelationshipsWorkspace from "./RelationshipsWorkspace";
import MediaWorkspace from "./MediaWorkspace";

const navigation = [
  { id: "overview", label: "Overview", icon: "⌂" },
  { id: "universes", label: "Universes", icon: "✧" },
  { id: "characters", label: "Characters", icon: "♙" },
  { id: "writing", label: "Writing library", icon: "▤" },
  { id: "relationships", label: "Relationships", icon: "♡" },
  { id: "media", label: "Media library", icon: "▧" },
  { id: "worldbuilding", label: "Locations & lore", icon: "⌖" },
  { id: "timelines", label: "Timelines & events", icon: "◷" },
  { id: "themes", label: "Themes & appearance", icon: "❋" },
  { id: "publishing", label: "Publishing", icon: "◇" },
  { id: "history", label: "Version history", icon: "↶" },
  { id: "backups", label: "Security & backups", icon: "⬡" },
  { id: "settings", label: "Settings", icon: "⚙" },
];

type OverviewStatistics = {
  universes: number;
  characters: number;
  works: number;
  media: number;
};

type UniverseStatus = "draft" | "ready" | "published" | "archived";
type UniverseVisibility = "private" | "unlisted" | "public";

type Universe = {
  id: string;
  title: string;
  slug: string | null;
  category: string | null;
  description: string | null;
  summary: string | null;
  status: UniverseStatus;
  visibility: UniverseVisibility;
  theme_key: string | null;
  sort_order: number;
  created_at?: string;
  updated_at?: string;
};

type UniverseForm = {
  title: string;
  category: string;
  summary: string;
  description: string;
  status: UniverseStatus;
  visibility: UniverseVisibility;
  theme_key: string;
  sort_order: string;
};

type DeletionCheck = {
  can_delete?: boolean;
  deletion_enabled?: boolean;
  dependencies?: Array<{
    name?: string;
    count?: number;
    [key: string]: unknown;
  }>;
  message?: string;
};

const emptyUniverseForm: UniverseForm = {
  title: "",
  category: "",
  summary: "",
  description: "",
  status: "draft",
  visibility: "private",
  theme_key: "",
  sort_order: "0",
};

const statusLabels: Record<UniverseStatus, string> = {
  draft: "Draft",
  ready: "Ready to publish",
  published: "Published",
  archived: "Archived",
};

function toUniverseForm(universe: Universe): UniverseForm {
  return {
    title: universe.title ?? "",
    category: universe.category ?? "",
    summary: universe.summary ?? "",
    description: universe.description ?? "",
    status: universe.status ?? "draft",
    visibility: universe.visibility ?? "private",
    theme_key: universe.theme_key ?? "",
    sort_order: String(universe.sort_order ?? 0),
  };
}

function AdminApp() {
  const [activeSection, setActiveSection] = useState("overview");
  const [menuOpen, setMenuOpen] = useState(false);

  const [statistics, setStatistics] =
    useState<OverviewStatistics | null>(null);
  const [statsError, setStatsError] = useState(false);

  const [universes, setUniverses] = useState<Universe[]>([]);
  const [universesLoading, setUniversesLoading] = useState(false);
  const [universesError, setUniversesError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingUniverse, setEditingUniverse] = useState<Universe | null>(null);
  const [universeForm, setUniverseForm] =
    useState<UniverseForm>(emptyUniverseForm);
  const [savingUniverse, setSavingUniverse] = useState(false);
  const [formError, setFormError] = useState("");
  const [actionMessage, setActionMessage] = useState("");

  const [archiveTarget, setArchiveTarget] = useState<Universe | null>(null);

  const [deletionCheck, setDeletionCheck] =
    useState<DeletionCheck | null>(null);
  const [deletionCheckLoading, setDeletionCheckLoading] = useState(false);
  const [deletionCheckError, setDeletionCheckError] = useState("");
  const [deleteConfirmationOpen, setDeleteConfirmationOpen] = useState(false);
  const [deletingUniverse, setDeletingUniverse] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  async function loadStatistics() {
    try {
      const response = await fetch("/admin/api/overview");
      if (!response.ok) throw new Error("Statistics could not be loaded.");

      const data = await response.json() as {
        status: string;
        statistics: OverviewStatistics;
      };

      if (data.status !== "online") {
        throw new Error("Statistics are unavailable.");
      }

      setStatistics(data.statistics);
      setStatsError(false);
    } catch {
      setStatsError(true);
    }
  }

  async function loadUniverses() {
    setUniversesLoading(true);
    setUniversesError("");

    try {
      const response = await fetch("/admin/api/universes");
      const data = await response.json() as {
        status?: string;
        universes?: Universe[];
        message?: string;
      };

      if (!response.ok || data.status !== "online") {
        throw new Error(data.message || "The universe directory could not be loaded.");
      }

      setUniverses(Array.isArray(data.universes) ? data.universes : []);
    } catch (error) {
      setUniversesError(
        error instanceof Error ? error.message : "Something went wrong."
      );
    } finally {
      setUniversesLoading(false);
    }
  }

  async function loadDeletionCheck(universe: Universe) {
    setDeletionCheck(null);
    setDeletionCheckError("");
    setDeletionCheckLoading(true);

    try {
      const response = await fetch(
        `/admin/api/universes/${encodeURIComponent(universe.id)}/deletion-check`
      );

      const data = await response.json() as DeletionCheck & {
        message?: string;
      };

      if (!response.ok) {
        throw new Error(data.message || "The deletion check could not be completed.");
      }

      setDeletionCheck(data);
    } catch (error) {
      setDeletionCheckError(
        error instanceof Error
          ? error.message
          : "The deletion check could not be completed."
      );
    } finally {
      setDeletionCheckLoading(false);
    }
  }

  useEffect(() => {
    void loadStatistics();
  }, []);

  useEffect(() => {
    if (activeSection === "universes") {
      void loadUniverses();
    }
  }, [activeSection]);

  const activeItem = navigation.find(
    (item) => item.id === activeSection,
  );

  const filteredUniverses = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();

    return universes.filter((universe) => {
      const matchesStatus =
        statusFilter === "all" || universe.status === statusFilter;

      const searchableText = [
        universe.title,
        universe.category,
        universe.summary,
        universe.description,
        universe.slug,
      ].filter(Boolean).join(" ").toLowerCase();

      return matchesStatus && (!query || searchableText.includes(query));
    });
  }, [universes, searchTerm, statusFilter]);

  function navigateTo(section: string) {
    setActiveSection(section);
    setMenuOpen(false);
    setActionMessage("");
  }

  function openCreateEditor() {
    setEditingUniverse(null);
    setUniverseForm(emptyUniverseForm);
    setFormError("");
    setActionMessage("");
    setDeletionCheck(null);
    setDeletionCheckError("");
    setDeleteError("");
    setDeleteConfirmationOpen(false);
    setEditorOpen(true);
  }

  function openEditEditor(universe: Universe) {
    setEditingUniverse(universe);
    setUniverseForm(toUniverseForm(universe));
    setFormError("");
    setActionMessage("");
    setDeleteError("");
    setDeleteConfirmationOpen(false);
    setEditorOpen(true);
    void loadDeletionCheck(universe);
  }

  function closeEditor() {
    if (savingUniverse || deletingUniverse) return;
    setEditorOpen(false);
    setEditingUniverse(null);
    setFormError("");
    setDeleteConfirmationOpen(false);
  }

  function updateForm<K extends keyof UniverseForm>(
    field: K,
    value: UniverseForm[K],
  ) {
    setUniverseForm((current) => ({ ...current, [field]: value }));
  }

  async function saveUniverse(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");

    if (!universeForm.title.trim()) {
      setFormError("Please give your universe a title.");
      return;
    }

    if (
      universeForm.status === "published" &&
      universeForm.visibility === "private"
    ) {
      setFormError(
        "A published universe must be public or unlisted. Please change its visibility."
      );
      return;
    }

    setSavingUniverse(true);

    const payload = {
      title: universeForm.title.trim(),
      category: universeForm.category.trim(),
      summary: universeForm.summary.trim(),
      description: universeForm.description.trim(),
      status: universeForm.status,
      visibility: universeForm.visibility,
      theme_key: universeForm.theme_key.trim(),
      sort_order: Number.parseInt(universeForm.sort_order, 10) || 0,
    };

    try {
      const isEditing = Boolean(editingUniverse);
      const url = isEditing
        ? `/admin/api/universes/${encodeURIComponent(editingUniverse!.id)}`
        : "/admin/api/universes";

      const response = await fetch(url, {
        method: isEditing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await response.json() as {
        status?: string;
        message?: string;
      };

      if (!response.ok) {
        throw new Error(data.message || "The universe could not be saved.");
      }

      setEditorOpen(false);
      setEditingUniverse(null);
      setActionMessage(
        isEditing ? "Your universe has been updated." : "Your new universe has been created."
      );

      await Promise.all([loadUniverses(), loadStatistics()]);
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : "Something went wrong while saving."
      );
    } finally {
      setSavingUniverse(false);
    }
  }

  async function archiveUniverse(universe: Universe) {
    setUniversesError("");
    setActionMessage("");

    try {
      const response = await fetch(
        `/admin/api/universes/${encodeURIComponent(universe.id)}/archive`,
        { method: "POST" },
      );

      const data = await response.json() as {
        status?: string;
        message?: string;
      };

      if (!response.ok) {
        throw new Error(data.message || "The universe could not be archived.");
      }

      setArchiveTarget(null);
      setActionMessage(`“${universe.title}” has been archived.`);
      await Promise.all([loadUniverses(), loadStatistics()]);
    } catch (error) {
      setUniversesError(
        error instanceof Error ? error.message : "The universe could not be archived."
      );
      setArchiveTarget(null);
    }
  }

  async function deleteUniverse() {
    if (!editingUniverse || deletingUniverse) return;

    setDeletingUniverse(true);
    setDeleteError("");

    try {
      const response = await fetch(
        `/admin/api/universes/${encodeURIComponent(editingUniverse.id)}`,
        { method: "DELETE" }
      );

      const data = await response.json() as {
        status?: string;
        message?: string;
      };

      if (!response.ok || data.status !== "deleted") {
        throw new Error(data.message || "The universe could not be deleted.");
      }

      const deletedTitle = editingUniverse.title;

      setDeleteConfirmationOpen(false);
      setEditorOpen(false);
      setEditingUniverse(null);
      setDeletionCheck(null);
      setActionMessage(`“${deletedTitle}” has been permanently deleted.`);

      await Promise.all([loadUniverses(), loadStatistics()]);
    } catch (error) {
      setDeleteError(
        error instanceof Error
          ? error.message
          : "Something went wrong while deleting the universe."
      );
    } finally {
      setDeletingUniverse(false);
    }
  }

  const deletionAllowed =
    deletionCheck?.can_delete === true &&
    deletionCheck?.deletion_enabled === true;

  return (
    <div className="admin-shell">
      <header className="admin-mobile-header">
        <button
          type="button"
          className="admin-menu-toggle"
          aria-label={menuOpen ? "Close navigation" : "Open navigation"}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(!menuOpen)}
        >
          {menuOpen ? "✕" : "☰"}
        </button>
        <span className="admin-brand">The Nightjar Archive</span>
      </header>

      {menuOpen && (
        <button
          type="button"
          className="admin-drawer-backdrop"
          aria-label="Close navigation"
          onClick={() => setMenuOpen(false)}
        />
      )}

      <aside
        className={`admin-sidebar ${menuOpen ? "admin-sidebar--open" : ""}`}
      >
        <div className="admin-sidebar-brand">
          <span className="admin-brand-name">The Nightjar Archive</span>
          <span className="admin-brand-caption">Curator's workspace</span>
        </div>

        <nav className="admin-navigation" aria-label="Admin navigation">
          {navigation.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`admin-nav-item ${
                activeSection === item.id ? "admin-nav-item--active" : ""
              }`}
              aria-current={activeSection === item.id ? "page" : undefined}
              onClick={() => navigateTo(item.id)}
            >
              <span className="admin-nav-icon" aria-hidden="true">
                {item.icon}
              </span>
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="admin-sidebar-footer">
          <a href="/" className="admin-public-link">
            ↗ View public archive
          </a>
          <span className="admin-footer-caption">Private curator access</span>
        </div>
      </aside>

      <main className="admin-main">
        <div className="admin-topbar">
          <span className="admin-breadcrumb">
            The Nightjar Archive / {activeItem?.label}
          </span>
          <span className="admin-status">Curator workspace</span>
        </div>

        <div className="admin-content">
          {activeSection === "overview" && (
            <>
              <header className="admin-page-heading">
                <span className="admin-eyebrow">YOUR ARCHIVE</span>
                <h1>Welcome back, Curator.</h1>
                <p>Your little corner of the world, all in one place.</p>
              </header>

              <section className="admin-overview-section">
                <h2>Archive overview</h2>
                <div className="admin-stat-grid">
                  {[
                    { label: "Universes", value: statistics?.universes },
                    { label: "Characters", value: statistics?.characters },
                    { label: "Writing entries", value: statistics?.works },
                    { label: "Media assets", value: statistics?.media },
                  ].map((item) => (
                    <article className="admin-stat-card" key={item.label}>
                      <span className="admin-stat-label">{item.label}</span>
                      <span className="admin-stat-value">
                        {item.value ?? "—"}
                      </span>
                      <span className="admin-stat-caption">
                        {statistics
                          ? "In your archive"
                          : statsError
                            ? "Unable to load data"
                            : "Loading archive data"}
                      </span>
                    </article>
                  ))}
                </div>
              </section>

              <section className="admin-overview-section">
                <h2>Quick access</h2>
                <div className="admin-quick-grid">
                  {[
                    { id: "universes", label: "Manage universes" },
                    { id: "characters", label: "Manage characters" },
                    { id: "writing", label: "Open writing library" },
                    { id: "media", label: "Open media library" },
                  ].map((item) => (
                    <button
                      type="button"
                      className="admin-quick-card"
                      key={item.id}
                      onClick={() => navigateTo(item.id)}
                    >
                      <span>{item.label}</span>
                      <span aria-hidden="true">↗</span>
                    </button>
                  ))}
                </div>
              </section>

              <section className="admin-overview-section">
                <h2>Recently edited</h2>
                <div className="admin-empty-panel">
                  <span className="admin-empty-icon">✧</span>
                  <p>Your recent archive activity will appear here.</p>
                </div>
              </section>
            </>
          )}

          {activeSection === "universes" && (
            <section className="universes-workspace">
              <header className="universes-heading">
                <div>
                  <span className="admin-eyebrow">YOUR WORLDS & STORIES</span>
                  <h1>Universes</h1>
                  <p>
                    A home for every world you've imagined. Create, organise
                    and look after your collections here.
                  </p>
                </div>
                <button
                  type="button"
                  className="universe-primary-button"
                  onClick={openCreateEditor}
                >
                  <span aria-hidden="true">＋</span> Create universe
                </button>
              </header>

              <div className="universes-summary">
                <div>
                  <span className="universes-summary-number">{universes.length}</span>
                  <span className="universes-summary-label">Total universes</span>
                </div>
                <div>
                  <span className="universes-summary-number">
                    {universes.filter((item) => item.status === "published").length}
                  </span>
                  <span className="universes-summary-label">Published</span>
                </div>
                <div>
                  <span className="universes-summary-number">
                    {universes.filter((item) => item.status === "draft").length}
                  </span>
                  <span className="universes-summary-label">In progress</span>
                </div>
              </div>

              <div className="universes-toolbar">
                <label className="universe-search">
                  <span aria-hidden="true">⌕</span>
                  <input
                    type="search"
                    value={searchTerm}
                    onChange={(event) => setSearchTerm(event.target.value)}
                    placeholder="Search your universes..."
                    aria-label="Search universes"
                  />
                </label>

                <label className="universe-filter">
                  <span className="universe-filter-label">Show</span>
                  <select
                    value={statusFilter}
                    onChange={(event) => setStatusFilter(event.target.value)}
                    aria-label="Filter universes by status"
                  >
                    <option value="all">All statuses</option>
                    <option value="draft">Draft</option>
                    <option value="ready">Ready to publish</option>
                    <option value="published">Published</option>
                    <option value="archived">Archived</option>
                  </select>
                </label>
              </div>

              {actionMessage && (
                <div className="universe-message" role="status">
                  {actionMessage}
                </div>
              )}

              {universesError && (
                <div className="universe-error" role="alert">
                  {universesError}
                  <button type="button" onClick={() => void loadUniverses()}>
                    Try again
                  </button>
                </div>
              )}

              {universesLoading ? (
                <div className="universe-empty-state">
                  <span className="universe-empty-symbol">✧</span>
                  <h2>Opening the archive...</h2>
                  <p>Your universes are being gathered.</p>
                </div>
              ) : filteredUniverses.length > 0 ? (
                <div className="universe-list">
                  {filteredUniverses.map((universe) => (
                    <article className="universe-card" key={universe.id}>
                      <div className="universe-card-main">
                        <div className="universe-card-symbol" aria-hidden="true">
                          ✧
                        </div>
                        <div className="universe-card-copy">
                          <div className="universe-card-meta">
                            <span className={`universe-status universe-status--${universe.status}`}>
                              {statusLabels[universe.status] ?? universe.status}
                            </span>
                            {universe.category && (
                              <span className="universe-category">
                                {universe.category}
                              </span>
                            )}
                          </div>
                          <h2>{universe.title}</h2>
                          {universe.summary && <p>{universe.summary}</p>}
                          <span className="universe-slug">
                            /{universe.slug || "no-slug"}
                          </span>
                        </div>
                      </div>
                      <div className="universe-card-actions">
                        <button
                          type="button"
                          className="universe-edit-button"
                          onClick={() => openEditEditor(universe)}
                        >
                          Edit
                        </button>
                        {universe.status !== "archived" && (
                          <button
                            type="button"
                            className="universe-archive-button"
                            onClick={() => setArchiveTarget(universe)}
                          >
                            Archive
                          </button>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="universe-empty-state">
                  <span className="universe-empty-symbol">✧</span>
                  <h2>
                    {universes.length === 0
                      ? "A world waiting to be imagined."
                      : "No matching universes"}
                  </h2>
                  <p>
                    {universes.length === 0
                      ? "Your archive is ready for its first universe. Give it a name and begin."
                      : "Try another search or change the status filter."}
                  </p>
                  {universes.length === 0 && (
                    <button
                      type="button"
                      className="universe-primary-button"
                      onClick={openCreateEditor}
                    >
                      ＋ Create your first universe
                    </button>
                  )}
                </div>
              )}
            </section>
          )}

          {activeSection === "characters" && <CharactersWorkspace />}

          {activeSection === "relationships" && <RelationshipsWorkspace />}

          {activeSection === "media" && <MediaWorkspace />}

          {activeSection !== "overview" &&
            activeSection !== "universes" &&
            activeSection !== "characters" &&
            activeSection !== "relationships" &&
            activeSection !== "media" && (
              <header className="admin-page-heading">
                <span className="admin-eyebrow">CURATOR WORKSPACE</span>
                <h1>{activeItem?.label}</h1>
                <p>This workspace is being prepared.</p>
              </header>
            )}
        </div>
      </main>

      {editorOpen && (
        <div className="universe-modal-backdrop">
          <section
            className="universe-editor"
            role="dialog"
            aria-modal="true"
            aria-labelledby="universe-editor-title"
          >
            <header className="universe-editor-header">
              <div>
                <span className="admin-eyebrow">
                  {editingUniverse ? "UNIVERSE DETAILS" : "A NEW WORLD"}
                </span>
                <h2 id="universe-editor-title">
                  {editingUniverse ? "Edit universe" : "Create a universe"}
                </h2>
                <p>You can change these details whenever you like.</p>
              </div>
              <button
                type="button"
                className="universe-close-button"
                onClick={closeEditor}
                aria-label="Close editor"
                disabled={savingUniverse || deletingUniverse}
              >
                ×
              </button>
            </header>

            <form className="universe-form" onSubmit={saveUniverse}>
              <label className="universe-field">
                <span>Universe title <span aria-hidden="true">*</span></span>
                <input
                  autoFocus
                  required
                  value={universeForm.title}
                  onChange={(event) => updateForm("title", event.target.value)}
                  placeholder="e.g. The Van der Linde Years"
                />
              </label>

              <label className="universe-field">
                <span>Category</span>
                <input
                  value={universeForm.category}
                  onChange={(event) => updateForm("category", event.target.value)}
                  placeholder="e.g. Alternate universe, original fiction"
                />
              </label>

              <label className="universe-field">
                <span>Short summary</span>
                <textarea
                  rows={2}
                  value={universeForm.summary}
                  onChange={(event) => updateForm("summary", event.target.value)}
                  placeholder="A short introduction to this universe..."
                />
              </label>

              <label className="universe-field">
                <span>Description</span>
                <textarea
                  rows={4}
                  value={universeForm.description}
                  onChange={(event) => updateForm("description", event.target.value)}
                  placeholder="A longer description or background..."
                />
              </label>

              <div className="universe-form-row">
                <label className="universe-field">
                  <span>Publishing status</span>
                  <select
                    value={universeForm.status}
                    onChange={(event) => updateForm("status", event.target.value as UniverseStatus)}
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
                    value={universeForm.visibility}
                    onChange={(event) => updateForm("visibility", event.target.value as UniverseVisibility)}
                  >
                    <option value="private">Private</option>
                    <option value="unlisted">Unlisted</option>
                    <option value="public">Public</option>
                  </select>
                </label>
              </div>

              <div className="universe-form-row">
                <label className="universe-field">
                  <span>Theme key</span>
                  <input
                    value={universeForm.theme_key}
                    onChange={(event) => updateForm("theme_key", event.target.value)}
                    placeholder="Optional theme identifier"
                  />
                </label>

                <label className="universe-field">
                  <span>Display order</span>
                  <input
                    type="number"
                    value={universeForm.sort_order}
                    onChange={(event) => updateForm("sort_order", event.target.value)}
                  />
                </label>
              </div>

              {formError && (
                <div className="universe-error" role="alert">{formError}</div>
              )}

              <footer className="universe-form-actions">
                <button
                  type="button"
                  className="universe-cancel-button"
                  onClick={closeEditor}
                  disabled={savingUniverse || deletingUniverse}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="universe-primary-button"
                  disabled={savingUniverse || deletingUniverse}
                >
                  {savingUniverse
                    ? "Saving..."
                    : editingUniverse
                      ? "Save changes"
                      : "Create universe"}
                </button>
              </footer>
            </form>

            {editingUniverse && (
              <section className="universe-delete-section">
                <h3>Danger zone</h3>
                <p>
                  Permanently delete this universe. This cannot be undone.
                  The archive will check for linked records before allowing deletion.
                </p>

                {deletionCheckLoading && (
                  <p role="status">Checking whether this universe can be deleted...</p>
                )}

                {deletionCheckError && (
                  <div className="universe-error" role="alert">
                    {deletionCheckError}
                    <button
                      type="button"
                      onClick={() => void loadDeletionCheck(editingUniverse)}
                    >
                      Try again
                    </button>
                  </div>
                )}

                {!deletionCheckLoading && deletionCheck && (
                  <p role="status">
                    {deletionAllowed
                      ? "No linked records found. This universe is eligible for deletion."
                      : `Deletion is unavailable. ${
                          deletionCheck.dependencies?.length
                            ? `${deletionCheck.dependencies.length} dependency checks reported linked records.`
                            : "The backend has not approved deletion."
                        }`}
                  </p>
                )}

                {deleteError && (
                  <div className="universe-error" role="alert">
                    {deleteError}
                  </div>
                )}

                <button
                  type="button"
                  className="universe-danger-button"
                  disabled={
                    !deletionAllowed ||
                    deletionCheckLoading ||
                    deletingUniverse ||
                    savingUniverse
                  }
                  onClick={() => {
                    setDeleteError("");
                    setDeleteConfirmationOpen(true);
                  }}
                >
                  {deletingUniverse
                    ? "Deleting..."
                    : deletionCheckLoading
                      ? "Checking..."
                      : "Delete universe"}
                </button>
              </section>
            )}
          </section>
        </div>
      )}

      {deleteConfirmationOpen && editingUniverse && (
        <div className="universe-modal-backdrop">
          <section
            className="universe-confirm-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-dialog-title"
          >
            <span className="admin-eyebrow">PERMANENT DELETION</span>
            <h2 id="delete-dialog-title">Delete this universe?</h2>
            <p>
              You are about to permanently delete <strong>{editingUniverse.title}</strong>.
              This cannot be undone. The archive will remove the universe record
              and apply its configured database relationships. Media files in
              storage will not be deleted.
            </p>
            <div className="universe-form-actions">
              <button
                type="button"
                className="universe-cancel-button"
                disabled={deletingUniverse}
                onClick={() => setDeleteConfirmationOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="universe-danger-button"
                disabled={deletingUniverse}
                onClick={() => void deleteUniverse()}
              >
                {deletingUniverse ? "Deleting..." : "Yes, permanently delete"}
              </button>
            </div>
          </section>
        </div>
      )}

      {archiveTarget && (
        <div className="universe-modal-backdrop">
          <section
            className="universe-confirm-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="archive-dialog-title"
          >
            <span className="admin-eyebrow">ARCHIVE RECORD</span>
            <h2 id="archive-dialog-title">Put this universe away?</h2>
            <p>
              <strong>{archiveTarget.title}</strong> will be marked as archived
              and made private. Its records will be retained; nothing is
              permanently deleted.
            </p>
            <div className="universe-form-actions">
              <button
                type="button"
                className="universe-cancel-button"
                onClick={() => setArchiveTarget(null)}
              >
                Keep universe
              </button>
              <button
                type="button"
                className="universe-danger-button"
                onClick={() => void archiveUniverse(archiveTarget)}
              >
                Archive universe
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

export default AdminApp;

