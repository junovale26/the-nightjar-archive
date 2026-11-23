
import { useEffect, useState } from "react";
import "./admin.css";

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

function AdminApp() {
  const [activeSection, setActiveSection] = useState("overview");
  const [menuOpen, setMenuOpen] = useState(false);

  const [statistics, setStatistics] =
    useState<OverviewStatistics | null>(null);

  const [statsError, setStatsError] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadStatistics() {
      try {
        const response = await fetch("/admin/api/overview");

        if (!response.ok) {
          throw new Error("Statistics could not be loaded.");
        }

        const data = await response.json() as {
          status: string;
          statistics: OverviewStatistics;
        };

        if (data.status !== "online") {
          throw new Error("Statistics are unavailable.");
        }

        if (active) {
          setStatistics(data.statistics);
        }
      } catch {
        if (active) {
          setStatsError(true);
        }
      }
    }

    loadStatistics();

    return () => {
      active = false;
    };
  }, []);

  const activeItem = navigation.find(
    (item) => item.id === activeSection,
  );

  function navigateTo(section: string) {
    setActiveSection(section);
    setMenuOpen(false);
  }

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
          <span className="admin-brand-name">
            The Nightjar Archive
          </span>
          <span className="admin-brand-caption">
            Curator's workspace
          </span>
        </div>

        <nav className="admin-navigation" aria-label="Admin navigation">
          {navigation.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`admin-nav-item ${
                activeSection === item.id
                  ? "admin-nav-item--active"
                  : ""
              }`}
              aria-current={
                activeSection === item.id ? "page" : undefined
              }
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
          <span className="admin-footer-caption">
            Private curator access
          </span>
        </div>
      </aside>

      <main className="admin-main">
        <div className="admin-topbar">
          <span className="admin-breadcrumb">
            The Nightjar Archive / {activeItem?.label}
          </span>
          <span className="admin-status">
            Curator workspace
          </span>
        </div>

        <div className="admin-content">
          {activeSection === "overview" ? (
            <>
              <header className="admin-page-heading">
                <span className="admin-eyebrow">
                  YOUR ARCHIVE
                </span>
                <h1>Welcome back, Curator.</h1>
                <p>
                  Your little corner of the world, all in one place.
                </p>
              </header>

              <section className="admin-overview-section">
                <h2>Archive overview</h2>

                <div className="admin-stat-grid">
                  {[
                    {
                      label: "Universes",
                      value: statistics?.universes,
                    },
                    {
                      label: "Characters",
                      value: statistics?.characters,
                    },
                    {
                      label: "Writing entries",
                      value: statistics?.works,
                    },
                    {
                      label: "Media assets",
                      value: statistics?.media,
                    },
                  ].map((item) => (
                    <article
                      className="admin-stat-card"
                      key={item.label}
                    >
                      <span className="admin-stat-label">
                        {item.label}
                      </span>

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
                    {
                      id: "universes",
                      label: "Manage universes",
                    },
                    {
                      id: "characters",
                      label: "Manage characters",
                    },
                    {
                      id: "writing",
                      label: "Open writing library",
                    },
                    {
                      id: "media",
                      label: "Open media library",
                    },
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
                  <p>
                    Your recent archive activity will appear here.
                  </p>
                </div>
              </section>
            </>
          ) : (
            <header className="admin-page-heading">
              <span className="admin-eyebrow">
                CURATOR WORKSPACE
              </span>
              <h1>{activeItem?.label}</h1>
              <p>
                This workspace is being prepared.
              </p>
            </header>
          )}
        </div>
      </main>
    </div>
  );
}

export default AdminApp;
