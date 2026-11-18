
const universes = [
  {
    number: "01",
    name: "The American Frontier",
    description: "Outlaws, old worlds and lives beyond the law.",
    category: "WESTERN",
    className: "frontier",
  },
  {
    number: "02",
    name: "Modern Worlds",
    description: "Different lives, familiar places and new possibilities.",
    category: "CONTEMPORARY",
    className: "modern",
  },
  {
    number: "03",
    name: "Other Realms",
    description: "Worlds that exist somewhere beyond the ordinary.",
    category: "MISCELLANEOUS",
    className: "other",
  },
];

function App() {
  return (
    <div className="site-shell">
      <header className="site-header">
        <a className="wordmark" href="#">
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
          Explore the archive ↗
        </a>
      </header>

      <main>
        <section className="hero-banner">
          <div className="hero-placeholder">
            <span className="placeholder-symbol">✳</span>
            <span className="placeholder-title">
              YOUR HEADER IMAGE
            </span>
            <span className="placeholder-caption">
              HOMEPAGE ARTWORK · REPLACE WHEN READY
            </span>
          </div>
        </section>

        <section className="specimen-feature">
          <div className="specimen-copy">
            <span className="eyebrow">A COLLECTOR'S ARCHIVE</span>
            <h1>
              A world of
              <br />
              <em>imagined lives.</em>
            </h1>
            <p>
              An ever-growing collection, carefully gathered
              and preserved.
            </p>
          </div>

          <div className="hero-art" aria-label="Decorative botanical artwork">
            <div className="art-paper">
              <span className="art-caption">SPECIMEN No. 001</span>
              <div className="art-orbit orbit-one" />
              <div className="art-orbit orbit-two" />
              <div className="art-leaf leaf-one">❧</div>
              <div className="art-leaf leaf-two">❧</div>
              <div className="art-center">
                <span>✳</span>
                <small>THE ARCHIVE</small>
              </div>
              <span className="art-bottom">COLLECTED STORIES · VOL. I</span>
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
            {universes.map((universe) => (
              <article
                className={`universe-card ${universe.className}`}
                key={universe.number}
              >
                <div className="universe-art">
                  <span>{universe.number}</span>
                  <span className="universe-decoration">✳</span>
                  <small>{universe.category}</small>
                </div>

                <div className="universe-details">
                  <h3>{universe.name}</h3>
                  <p>{universe.description}</p>
                  <span className="card-link">VIEW COLLECTION ↗</span>
                </div>
              </article>
            ))}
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
        <span>A PRIVATE COLLECTION · A PUBLIC MUSEUM</span>
        <span>MMXXVI</span>
      </footer>
    </div>
  );
}

export default App;
