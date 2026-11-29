
import { useEffect, useState } from "react";
import PublicRelationships from "./PublicRelationships";
import PublicCharacters from "./PublicCharacters";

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

const universeSections = [
  {
    id: "characters",
    number: "01",
    title: "Characters",
    subtitle: "The people who inhabit this world",
    description: "Meet the characters, explore their dossiers and discover the lives that shape this universe.",
  },
  {
    id: "relationships",
    number: "02",
    title: "Relationships",
    subtitle: "Connections, loyalties and histories",
    description: "Explore the ties between characters, from enduring affection to old rivalries and complicated histories.",
  },
  {
    id: "history",
    number: "03",
    title: "History",
    subtitle: "Events that shaped the world",
    description: "A record of important events, timelines and the moments that changed this universe.",
  },
  {
    id: "literature",
    number: "04",
    title: "Literature",
    subtitle: "Stories from this universe",
    description: "Read stories, chapters, letters, journals and other written pieces belonging to this world.",
  },
  {
    id: "media",
    number: "05",
    title: "Media",
    subtitle: "Images and collected material",
    description: "Browse artwork, visual references, galleries and other collected material.",
  },
];

function App() {
  const [universes, setUniverses] = useState<Universe[]>([]);
  const [loadingUniverses, setLoadingUniverses] = useState(true);
  const [universeError, setUniverseError] = useState(false);

  const pathname = window.location.pathname;

  const characterRoute = pathname.match(
    /^\/universes\/([^/]+)\/characters(?:\/([^/]+))?\/?$/
  );

  const universeRoute = pathname.match(/^\/universes\/([^/]+)\/?$/);

  const requestedUniverseSlug = characterRoute
    ? decodeURIComponent(characterRoute[1])
    : universeRoute
      ? decodeURIComponent(universeRoute[1])
      : null;

  const requestedCharacterSlug = characterRoute?.[2]
    ? decodeURIComponent(characterRoute[2])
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

  const siteHeader = (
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
      <a className="header-link" href="/#universes">
        {"Explore the archive \u2197"}
      </a>
    </header>
  );

  if (requestedUniverseSlug) {
    return (
      <div className="site-shell universe-page">
        {siteHeader}

        <main className="universe-page-main">
          {loadingUniverses ? (
            <div className="universe-loading">
              <span className="eyebrow">THE NIGHTJAR ARCHIVE</span>
              <p>Opening this collection{"\u2026"}</p>
            </div>
          ) : currentUniverse ? (
            characterRoute ? (
              <>
                <section className="universe-masthead">
                  <div className="universe-masthead-inner">
                    <span className="universe-kicker">
                      {currentUniverse.category || "A COLLECTION OF IMAGINED WORLDS"}
                    </span>
                    <h1>{currentUniverse.title}</h1>
                    <span className="universe-masthead-rule" />
                    <p>THE PEOPLE WITHIN THIS WORLD</p>
                  </div>
                  <span className="universe-masthead-index">
                    THE NIGHTJAR ARCHIVE&nbsp; / &nbsp;CHARACTERS
                  </span>
                </section>

                <nav className="universe-local-nav" aria-label="Explore this universe">
                  <a href={`/universes/${encodeURIComponent(currentUniverse.slug || currentUniverse.id)}`}>
                    Overview
                  </a>
                  <a href="#characters">Characters</a>
                  <a href={`/universes/${encodeURIComponent(currentUniverse.slug || currentUniverse.id)}#relationships`}>
                    Relationships
                  </a>
                </nav>

                <PublicCharacters
                  universe={currentUniverse}
                  characterSlug={requestedCharacterSlug}
                />

                <div className="universe-return">
                  <a href={`/universes/${encodeURIComponent(currentUniverse.slug || currentUniverse.id)}`}>
                    {"\u2190"} Return to {currentUniverse.title}
                  </a>
                </div>
              </>
            ) : (
              <>
                <section className="universe-masthead">
                  <div className="universe-masthead-inner">
                    <span className="universe-kicker">
                      {currentUniverse.category || "A COLLECTION OF IMAGINED WORLDS"}
                    </span>
                    <h1>{currentUniverse.title}</h1>
                    <span className="universe-masthead-rule" />
                    <p>AN ARCHIVE WITHIN THE ARCHIVE</p>
                  </div>
                  <span className="universe-masthead-index">THE NIGHTJAR ARCHIVE&nbsp; / &nbsp;COLLECTION</span>
                </section>

                <nav className="universe-local-nav" aria-label="Explore this universe">
                  {universeSections.map((section) => (
                    <a key={section.id} href={`#${section.id}`}>
                      {section.title}
                    </a>
                  ))}
                </nav>

                <section className="universe-artwork-area">
                  <div className="universe-artwork-placeholder">
                    <span className="artwork-corner artwork-corner-top">â³</span>
                    <span className="artwork-placeholder-label">A VISUAL INTRODUCTION</span>
                    <span className="artwork-placeholder-title">{currentUniverse.title}</span>
                    <span className="artwork-placeholder-note">UNIVERSE HEADER ARTWORK</span>
                    <span className="artwork-corner artwork-corner-bottom">â³</span>
                  </div>
                  <p className="universe-artwork-caption">
                    A collected impression of the world within.
                  </p>
                </section>

                <section className="universe-introduction">
                  <div className="universe-introduction-heading">
                    <span className="eyebrow">AN INTRODUCTION</span>
                    <span className="universe-section-number">I</span>
                  </div>
                  <div className="universe-description">
                    <h2>About this universe</h2>
                    <p>
                      {currentUniverse.description ||
                        currentUniverse.summary ||
                        "Every world begins somewhere. This is the place for its history, atmosphere, ideas and the things worth knowing before you wander further."}
                    </p>
                    <span className="universe-description-divider" />
                    <span className="universe-description-foot">
                      {currentUniverse.category || "A NIGHTJAR ARCHIVE COLLECTION"}
                    </span>
                  </div>
                </section>

                <section className="universe-explore">
                  <div className="universe-explore-heading">
                    <div>
                      <span className="eyebrow">THE COLLECTION INDEX</span>
                      <h2>Explore this world<span>.</span></h2>
                    </div>
                    <p>
                      Follow a thread through its people, connections, histories
                      and stories.
                    </p>
                  </div>

                  <div className="universe-section-grid">
                    {universeSections.map((section) => (
                      <article
                        className="universe-section-card"
                        id={section.id === "relationships" ? undefined : section.id}
                        key={section.id}
                      >
                        <div className="universe-section-card-top">
                          <span>{section.number} / COLLECTION</span>
                          <span className="universe-card-flourish">{"\u2767"}</span>
                        </div>
                        <div>
                          <span className="universe-section-subtitle">{section.subtitle}</span>
                          <h3>{section.title}</h3>
                          <p>{section.description}</p>
                        </div>

                        {section.id === "characters" ? (
                          <a
                            className="universe-section-card-bottom universe-section-card-link"
                            href={`/universes/${encodeURIComponent(currentUniverse.slug || currentUniverse.id)}/characters`}
                          >
                            EXPLORE CHARACTERS ↗
                          </a>
                        ) : section.id === "relationships" ? (
                          <a
                            className="universe-section-card-bottom universe-section-card-link"
                            href="#relationships"
                          >
                            EXPLORE RELATIONSHIPS ↗
                          </a>
                        ) : (
                          <span className="universe-section-card-bottom">
                            CONTENT WILL APPEAR HERE
                          </span>
                        )}
                      </article>
                    ))}
                  </div>
                </section>

                <section className="universe-relationships" id="relationships">
                  <div className="universe-explore-heading">
                    <div>
                      <span className="eyebrow">THE CONNECTIONS INDEX</span>
                      <h2>People &amp; relationships<span>.</span></h2>
                    </div>
                    <p>
                      A map of the connections, loyalties, affections and histories
                      that bind this world together.
                    </p>
                  </div>

                  <PublicRelationships
                    universeSlug={currentUniverse.slug || currentUniverse.id}
                  />
                </section>

                <div className="universe-return">
                  <a href="/#universes">{"\u2190"} Return to all universes</a>
                </div>
              </>
            )
          ) : (
            <section className="universe-unavailable">
              <span className="eyebrow">COLLECTION NOT FOUND</span>
              <h1>This world is not available.</h1>
              <p>
                It may be unpublished, private, or the address may have changed.
              </p>
              <a href="/#universes">Return to the archive</a>
            </section>
          )}
        </main>

        <footer className="site-footer">
          <span>THE NIGHTJAR ARCHIVE</span>
          <span>{"A PRIVATE COLLECTION \u00B7 A PUBLIC MUSEUM"}</span>
          <span>MMXXVI</span>
        </footer>

        <style>{`
          .universe-page-main { width: 100%; }
          .universe-loading, .universe-unavailable { min-height: 55vh; display:flex; flex-direction:column; justify-content:center; align-items:center; text-align:center; padding:64px 24px; }
          .universe-loading p { font-family: Georgia, serif; font-size:1.5rem; }
          .universe-masthead { position:relative; min-height:270px; display:flex; align-items:center; justify-content:center; overflow:hidden; padding:54px 24px 48px; color:#eeeee3; background:#344532; text-align:center; }
          .universe-masthead::before, .universe-masthead::after { content:""; position:absolute; width:260px; height:260px; border:1px solid rgba(235,237,222,.15); border-radius:50%; }
          .universe-masthead::before { left:-135px; top:-125px; }
          .universe-masthead::after { right:-145px; bottom:-165px; width:330px; height:330px; }
          .universe-masthead-inner { position:relative; z-index:1; width:min(100%,900px); }
          .universe-kicker, .universe-masthead-inner > p, .universe-masthead-index { display:block; font-size:.65rem; letter-spacing:.24em; text-transform:uppercase; }
          .universe-kicker { color:#c4c9b8; margin-bottom:18px; }
          .universe-masthead h1 { margin:0; font-family:Georgia, 'Times New Roman', serif; font-size:clamp(2.6rem,8vw,6rem); font-weight:400; line-height:1.04; letter-spacing:-.035em; overflow-wrap:anywhere; }
          .universe-masthead-rule { display:block; width:54px; height:1px; margin:25px auto 17px; background:#aeb69f; }
          .universe-masthead-inner > p { margin:0; color:#c4c9b8; }
          .universe-masthead-index { position:absolute; right:18px; bottom:14px; color:rgba(238,238,227,.55); font-size:.52rem; letter-spacing:.16em; }
          .universe-local-nav { position:sticky; top:0; z-index:5; display:flex; gap:0; overflow-x:auto; scrollbar-width:none; background:#eeede3; border-bottom:1px solid rgba(53,68,49,.2); box-shadow:0 5px 15px rgba(37,44,31,.04); }
          .universe-local-nav::-webkit-scrollbar { display:none; }
          .universe-local-nav a { flex:0 0 auto; padding:17px 21px; color:#3c4738; text-decoration:none; font-size:.72rem; letter-spacing:.13em; text-transform:uppercase; white-space:nowrap; }
          .universe-local-nav a:hover { background:rgba(69,87,62,.08); }
          .universe-artwork-area { padding:28px 22px 18px; }
          .universe-artwork-placeholder { position:relative; min-height:230px; display:flex; flex-direction:column; justify-content:center; align-items:center; gap:15px; overflow:hidden; border:1px solid #b7b9a7; background:linear-gradient(135deg,#d9dacb,#e5e4d8 55%,#d0d3c2); color:#53624c; text-align:center; }
          .universe-artwork-placeholder::before { content:""; position:absolute; inset:13px; border:1px solid rgba(75,91,67,.3); pointer-events:none; }
          .artwork-corner { position:absolute; font-size:1.4rem; color:#7c8b70; }
          .artwork-corner-top { top:25px; left:29px; }
          .artwork-corner-bottom { right:29px; bottom:25px; }
          .artwork-placeholder-label, .artwork-placeholder-note { font-size:.58rem; letter-spacing:.22em; }
          .artwork-placeholder-title { max-width:90%; font-family:Georgia,serif; font-size:clamp(1.8rem,6vw,3.4rem); }
          .universe-artwork-caption { margin:10px 0 0; text-align:right; color:#777b6d; font-family:Georgia,serif; font-size:.85rem; font-style:italic; }
          .universe-introduction { display:grid; grid-template-columns:minmax(130px,.65fr) 1.35fr; gap:30px; padding:52px 7.5%; background:#e5e5d8; }
          .universe-introduction-heading { display:flex; flex-direction:column; justify-content:space-between; align-items:flex-start; color:#67745d; }
          .universe-section-number { font-family:Georgia,serif; font-size:4.5rem; color:#a0a692; line-height:1; }
          .universe-description { max-width:680px; }
          .universe-description h2 { margin:0 0 17px; color:#344532; font-family:Georgia,serif; font-size:clamp(1.6rem,4vw,2.4rem); font-weight:400; }
          .universe-description p { margin:0; color:#4d5547; font-family:Georgia,serif; font-size:1.05rem; line-height:1.85; white-space:pre-line; }
          .universe-description-divider { display:block; width:48px; height:1px; margin:25px 0 13px; background:#9da58f; }
          .universe-description-foot { color:#7a806f; font-size:.58rem; letter-spacing:.18em; }
          .universe-explore { padding:58px 22px 65px; }
          .universe-explore-heading { display:flex; align-items:end; justify-content:space-between; gap:25px; margin:0 0 28px; }
          .universe-explore-heading h2 { margin:10px 0 0; color:#344532; font-family:Georgia,serif; font-size:clamp(2rem,5vw,3rem); font-weight:400; }
          .universe-explore-heading h2 span { color:#8a967c; }
          .universe-explore-heading > p { max-width:270px; margin:0 0 5px; color:#697061; font-family:Georgia,serif; font-size:.95rem; line-height:1.6; }
          .universe-section-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:15px; }
          .universe-section-card { min-height:235px; display:flex; flex-direction:column; justify-content:space-between; padding:20px; border:1px solid #c7c8b8; background:#e8e8dc; scroll-margin-top:75px; }
          .universe-section-card-top, .universe-section-card-bottom { display:flex; justify-content:space-between; color:#7c8472; font-size:.55rem; letter-spacing:.16em; }
          .universe-card-flourish { color:#829075; font-size:1.2rem; }
          .universe-section-subtitle { color:#7c8472; font-size:.62rem; letter-spacing:.12em; text-transform:uppercase; }
          .universe-section-card h3 { margin:9px 0; color:#344532; font-family:Georgia,serif; font-size:1.8rem; font-weight:400; }
          .universe-section-card p { max-width:390px; margin:0; color:#596052; font-size:.83rem; line-height:1.65; }
          .universe-section-card-bottom { margin-top:24px; padding-top:12px; border-top:1px solid #d0d1c3; }
          .universe-section-card-link { color:#53634b; text-decoration:none; cursor:pointer; }
          .universe-section-card-link:hover { color:#344532; }
          .universe-relationships { padding:58px 22px 65px; background:#e5e5d8; scroll-margin-top:65px; }
          .universe-relationships .universe-explore-heading { max-width:1100px; margin-left:auto; margin-right:auto; }
          .universe-return { padding:0 22px 55px; text-align:center; }
          .universe-return a, .universe-unavailable a { color:#53634b; font-size:.7rem; letter-spacing:.13em; text-decoration:none; text-transform:uppercase; }
          .universe-unavailable h1 { max-width:650px; color:#344532; font-family:Georgia,serif; font-size:clamp(2.3rem,7vw,4rem); font-weight:400; }
          .universe-unavailable p { color:#68705f; font-family:Georgia,serif; }
          @media (max-width:600px) {
            .universe-relationships { padding:43px 15px 48px; }
            .universe-masthead { min-height:235px; padding:45px 20px 42px; }
            .universe-masthead-index { right:10px; font-size:.45rem; }
            .universe-local-nav a { padding:15px 16px; font-size:.63rem; }
            .universe-artwork-area { padding:18px 14px 15px; }
            .universe-artwork-placeholder { min-height:205px; }
            .universe-introduction { grid-template-columns:1fr; gap:18px; padding:38px 25px; }
            .universe-introduction-heading { flex-direction:row; align-items:center; }
            .universe-section-number { font-size:2.5rem; }
            .universe-explore { padding:43px 15px 48px; }
            .universe-explore-heading { display:block; }
            .universe-explore-heading > p { margin-top:13px; }
            .universe-section-grid { grid-template-columns:1fr; gap:11px; }
            .universe-section-card { min-height:205px; }
          }
        `}</style>
      </div>
    );
  }

  return (
    <div className="site-shell">
      {siteHeader}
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
            You never know enough about your characters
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
              What a strange thing to consider inaginging a world
              into being with nothing but words, intention, and desire.
            </p>
          </div>

          <div className="universe-grid">
            {loadingUniverses && (
              <p className="collection-message">Gathering the collections{"\u2026"}</p>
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
                <article className={`universe-card ${categoryClass(universe.category)}`} key={universe.id}>
                  <div className="universe-art">
                    <span>{String(index + 1).padStart(2, "0")}</span>
                    <span className="universe-decoration">â³</span>
                    <small>{category.toUpperCase()}</small>
                  </div>
                  <div className="universe-details">
                    <h3>{universe.title}</h3>
                    <p>{description}</p>
                    <a className="card-link" href={`/universes/${encodeURIComponent(slug)}`}>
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
            all you do is sit down at a typewriter and bleed." <em> - Ernest Hemmingway</em>
          </h2>
          <p>
            Write it. Shoot it. Publish it. Crochet it. Saute it.
            Whatever. MAKE!
          </p>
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

export default App;
