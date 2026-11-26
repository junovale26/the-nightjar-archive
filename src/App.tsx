import { useEffect, useState } from "react";

type Universe = {
  id: string;
  title: string;
  slug: string | null;
  summary: string | null;
  category: string | null;
  description: string | null;
  sort_order: number;
};

const categoryClass = (category: string | null) => {
  const value = (category ?? "other").toLowerCase();
  if (value.includes("western") || value.includes("frontier")) return "frontier";
  if (value.includes("modern") || value.includes("contemporary")) return "modern";
  return "other";
};

function App() {
  const [universes, setUniverses] = useState<Universe[]>([]);
  const [loadingUniverses, setLoadingUniverses] = useState(true);
  const [universeError, setUniverseError] = useState(false);

  const universeRoute = window.location.pathname.match(/^\/universes\/([^/]+)\/?$/);
  const requestedUniverseSlug = universeRoute
    ? decodeURIComponent(universeRoute[1])
    : null;
  const currentUniverse = requestedUniverseSlug
    ? universes.find((universe) => (universe.slug || universe.id) === requestedUniverseSlug)
    : null;

  useEffect(() => {
    let active = true;

    fetch("/api/public/universes")
      .then((response) => {
        if (!response.ok) throw new Error("Could not load collections.");
        return response.json();
      })
      .then((data: { universes?: Universe[] }) => {
        if (!active) return;
        setUniverses(Array.isArray(data.universes) ? data.universes : []);
        setUniverseError(false);
      })
      .catch(() => {
        if (active) setUniverseError(true);
      })
      .finally(() => {
        if (active) setLoadingUniverses(false);
      });

    return () => {
      active = false;
    };
  }, []);

  if (requestedUniverseSlug) {
    return (
      <div className="site-shell">
        <header className="site-header">
          <a className="wordmark" href="/">
            <span className="wordmark-symbol">N</span>
            <span><strong>The Nightjar Archive</strong><small>A PRIVATE COLLECTION</small></span>
          </a>
          <nav className="main-nav"><a href="/#universes">All universes</a><a href="/#collection">The Collection</a></nav>
          <a className="header-link" href="/#universes">â Back to the archive</a>
        </header>
        <main>
          <section className="universe-section">
            {loadingUniverses ? (
              <p className="collection-message">Opening this collectionâ¦</p>
            ) : currentUniverse ? (
              <>
                <div className="section-heading">
                  <div><span className="eyebrow">{currentUniverse.category || "THE COLLECTION"}</span><h2>{currentUniverse.title}<span>.</span></h2></div>
                  <p>{currentUniverse.description || currentUniverse.summary || "A collection of characters, histories and stories."}</p>
                </div>
                <p className="collection-message">This collection is being assembled. Its characters, locations, stories and relationship web will appear here as those sections are brought online.</p>
              </>
            ) : (
              <p className="collection-message">{universeError ? "This collection could not be loaded." : "This collection is not available."}</p>
            )}
          </section>
        </main>
        <footer className="site-footer"><span>THE NIGHTJAR ARCHIVE</span><span>A PRIVATE COLLECTION Â· A PUBLIC MUSEUM</span><span>MMXXVI</span></footer>
      </div>
    );
  }

  return (
    <div className="site-shell">
      <header className="site-header">
        <a className="wordmark" href="/">
          <span className="wordmark-symbol">N</span>
          <span>
            <strong>The Nightjar Archive</strong>
            <small>A PRIVATE COLLECTION</small>
          </span>
        </a>

        <nav className="main-nav">
          <a href="#collection">The Collection</a>
          <a href="#universes">Universes</a>
          <a href="#about">About</a>
        </nav>

        <a className="header-link" href="#collection">
          Explore the archive â
        </a>
      </header>

      <main>
        <section className="hero-banner">
          <div className="hero-placeholder">
            <span className="placeholder-symbol">â³</span>
            <span className="placeholder-title">YOUR HEADER IMAGE</span>
            <span className="placeholder-caption">
              HOMEPAGE ARTWORK Â· REPLACE WHEN READY
            </span>
          </div>
        </section>

        <section className="specimen-feature">
          <div className="hero-art" aria-label="Decorative botanical artwork">
            <div className="art-paper">
              <span className="art-caption">SPECIMEN No. 001</span>
              <div className="art-orbit orbit-one" />
              <div className="art-orbit orbit-two" />
              <div className="art-leaf leaf-one">â§</div>
              <div className="art-leaf leaf-two">â§</div>
              <div className="art-center">
                <span>â³</span>
                <small>THE ARCHIVE</small>
              </div>
              <span className="art-bottom">COLLECTED STORIES Â· VOL. I</span>
            </div>
            <span className="art-side-note">A STUDY IN IMAGINED WORLDS</span>
          </div>
        </section>

        <section className="intro-strip" id="about">
          <span>01 / THE ARCHIVE</span>
          <p>
            Not everything worth preserving has happened.
            Some things are made, remembered, and kept.
          </p>
          <span>EST. MMXXVI</span>
        </section>

        <section className="universe-section" id="universes">
          <div className="section-heading">
            <div>
              <span className="eyebrow">EXPLORE BY WORLD</span>
              <h2>The collections<span>.</span></h2>
            </div>
            <p>
              Each world has its own history, inhabitants
              and identity. Choose a collection to begin.
            </p>
          </div>

          <div className="universe-grid">
            {loadingUniverses && (
              <p className="collection-message">Gathering the collectionsâ¦</p>
            )}

            {!loadingUniverses && universeError && (
              <p className="collection-message">
                The collections could not be loaded just now. Please try again shortly.
              </p>
            )}

            {!loadingUniverses && !universeError && universes.length === 0 && (
              <p className="collection-message">
                No public collections have been published yet.
              </p>
            )}

            {!loadingUniverses && !universeError && universes.map((universe, index) => {
              const slug = universe.slug || universe.id;
              const category = universe.category?.trim() || "COLLECTION";
              const description = universe.description || universe.summary || "A collection of characters, histories and stories.";

              return (
                <article
                  className={`universe-card ${categoryClass(universe.category)}`}
                  key={universe.id}
                >
                  <div className="universe-art">
                    <span>{String(index + 1).padStart(2, "0")}</span>
                    <span className="universe-decoration">â³</span>
                    <small>{category.toUpperCase()}</small>
                  </div>

                  <div className="universe-details">
                    <h3>{universe.title}</h3>
                    <p>{description}</p>
                    <a className="card-link" href={`/universes/${encodeURIComponent(slug)}`}>
                      VIEW COLLECTION â
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        <section className="collection-note" id="collection">
          <span className="eyebrow">A NOTE FROM THE COLLECTOR</span>
          <h2>
            Some lives are
            <br />
            too interesting to <em>leave unwritten.</em>
          </h2>
          <p>
            Characters, connections, histories and fragments of stories.
            All gathered in one place, each with a world of their own.
          </p>
        </section>
      </main>

      <footer className="site-footer">
        <span>THE NIGHTJAR ARCHIVE</span>
        <span>A PRIVATE COLLECTION Â· A PUBLIC MUSEUM</span>
        <span>MMXXVI</span>
      </footer>
    </div>
  );
}

export default App;
