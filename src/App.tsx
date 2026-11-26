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
    ? universes.find(
        (universe) => (universe.slug || universe.id) === requestedUniverseSlug
      )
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
            <span>
              <strong>The Nightjar Archive</strong>
              <small>A PRIVATE COLLECTION</small>
            </span>
          </a>

          <nav className="main-nav" aria-label="Main navigation">
            <a href="/#universes">Universes</a>
            <a href="/literature">Literature</a>
            <a href="/gallery">Gallery</a>
            <a href="/contact">Contact</a>
          </nav>

          <a className="header-link" href="/">
            {"\u2190 Back to the archive"}
          </a>
        </header>

        <main>
          <section className="universe-section">
            {loadingUniverses ? (
              <p className="collection-message">Opening this collection{"\u2026"}</p>
            ) : currentUniverse ? (
              <>
                <div className="section-heading">
                  <div>
                    <span className="eyebrow">
                      {currentUniverse.category || "THE COLLECTION"}
                    </span>
                    <h2>
                      {currentUniverse.title}
                      <span>.</span>
                    </h2>
                  </div>
                  <p>
                    {currentUniverse.description ||
                      currentUniverse.summary ||
                      "A collection of characters, histories and stories."}
                  </p>
                </div>

                <p className="collection-message">
                  This collection is being assembled. Its characters, locations,
                  stories and relationship web will appear here as those sections
                  are brought online.
                </p>
              </>
            ) : (
              <p className="collection-message">
                {universeError
                  ? "This collection could not be loaded."
                  : "This collection is not available."}
              </p>
            )}
          </section>
        </main>

        <footer className="site-footer">
          <span>THE NIGHTJAR ARCHIVE</span>
          <span>{"A PRIVATE COLLECTION \u00B7 A PUBLIC MUSEUM"}</span>
          <span>MMXXVI</span>
        </footer>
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

        <nav className="main-nav" aria-label="Main navigation">
          <a href="#universes">Universes</a>
          <a href="/literature">Literature</a>
          <a href="/gallery">Gallery</a>
          <a href="/contact">Contact</a>
        </nav>

        <a className="header-link" href="#universes">
          {"Explore the archive \u2197"}
        </a>
      </header>

      <main>
        <section className="hero-banner" aria-label="Homepage header artwork">
          <div
            className="hero-placeholder"
            role="img"
            aria-label="Space reserved for the archive's header artwork"
          />
        </section>

        <section className="specimen-feature">
          <div className="hero-art" aria-label="Decorative botanical artwork">
            <div className="art-paper">
              <span className="art-caption">SPECIMEN No. 001</span>
              <div className="art-orbit orbit-one" />
              <div className="art-orbit orbit-two" />
              <div className="art-leaf leaf-one">{"\u2767"}</div>
              <div className="art-leaf leaf-two">{"\u2767"}</div>
              <div className="art-center">
                <span>{"\u2733"}</span>
                <small>THE ARCHIVE</small>
              </div>
              <span className="art-bottom">COLLECTIONS {"\u00B7"} VOL. I</span>
            </div>
            <span className="art-side-note">A STUDY IN CREATION</span>
          </div>
        </section>

        <section className="intro-strip" id="about">
          <span>01 / THE ARCHIVE</span>
          <p>You never know enough about your characters</p>
          <span>EST. MMXXVI</span>
        </section>

        <section className="universe-section" id="universes">
          <div className="section-heading">
            <div>
              <span className="eyebrow">EXPLORE BY WORLD</span>
              <h2>
                The collections<span>.</span>
              </h2>
            </div>
            <p>
              What a strange thing to consider, imagining a world into being
              with nothing but words, intention, and desire.
            </p>
          </div>

          <div className="universe-grid">
            {loadingUniverses && (
              <p className="collection-message">
                Gathering the collections{"\u2026"}
              </p>
            )}

            {!loadingUniverses && universeError && (
              <p className="collection-message">
                The collections could not be loaded just now. Please try again
                shortly.
              </p>
            )}

            {!loadingUniverses && !universeError && universes.length === 0 && (
              <p className="collection-message">
                No public collections have been published yet.
              </p>
            )}

            {!loadingUniverses &&
              !universeError &&
              universes.map((universe, index) => {
                const slug = universe.slug || universe.id;
                const category = universe.category?.trim() || "COLLECTION";
                const description =
                  universe.description ||
                  universe.summary ||
                  "A collection of characters, histories and stories.";

                return (
                  <article
                    className={`universe-card ${categoryClass(universe.category)}`}
                    key={universe.id}
                  >
                    <div className="universe-art">
                      <span>{String(index + 1).padStart(2, "0")}</span>
                      <span className="universe-decoration">{"\u2733"}</span>
                      <small>{category.toUpperCase()}</small>
                    </div>

                    <div className="universe-details">
                      <h3>{universe.title}</h3>
                      <p>{description}</p>
                      <a
                        className="card-link"
                        href={`/universes/${encodeURIComponent(slug)}`}
                      >
                        {"VIEW COLLECTION \u2197"}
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
            "There is nothing to write,
            <br />
            all you do is sit down at a typewriter and bleed."{" "}
            <em>â Ernest Hemingway</em>
          </h2>
          <p>
            Write it. Shoot it. Publish it. Crochet it. SautÃ© it. Whatever.
            MAKE!
          </p>
        </section>
      </main>

      <footer className="site-footer">
        <span>THE NIGHTJAR ARCHIVE</span>
        <span>{"A PRIVATE COLLECTION \u00B7 A PUBLIC MUSEUM"}</span>
        <span>EST. MMXXVI</span>
      </footer>
    </div>
  );
}

export default App;
