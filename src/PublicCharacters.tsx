
import { useEffect, useState } from "react";

type PublicUniverse = {
  id: string;
  title: string;
  slug: string | null;
  category: string | null;
};

type PublicCharacterCard = {
  id: string;
  slug: string;
  canonical_name: string;
  aliases: string[];
  version_name: string | null;
  summary: string | null;
  profile_picture_url: string | null;
};

type PublicCharacter = PublicCharacterCard & {
  universe_title: string;
  biography: string | null;
  appearance_description: string | null;
  character_summary: string | null;
};

type Props = {
  universe: PublicUniverse;
  characterSlug: string | null;
};

export default function PublicCharacters({
  universe,
  characterSlug,
}: Props) {
  const [characters, setCharacters] = useState<PublicCharacterCard[]>([]);
  const [character, setCharacter] = useState<PublicCharacter | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const universeSlug = universe.slug || universe.id;
  const collectionUrl =
    `/universes/${encodeURIComponent(universeSlug)}/characters`;

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setError("");
      setCharacter(null);

      try {
        const endpoint = characterSlug
          ? `${collectionUrl}/${encodeURIComponent(characterSlug)}`
          : collectionUrl;

        const response = await fetch(
          `/api/public${endpoint.replace(/^\/universes/, `/universes`)}`
        );

        const data = await response.json() as {
          status?: string;
          characters?: PublicCharacterCard[];
          character?: PublicCharacter;
          message?: string;
        };

        if (!response.ok || data.status !== "online") {
          throw new Error(data.message || "The character collection could not be loaded.");
        }

        if (!active) return;

        if (characterSlug) {
          if (!data.character) {
            throw new Error("This character is not available.");
          }
          setCharacter(data.character);
        } else {
          setCharacters(Array.isArray(data.characters) ? data.characters : []);
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "The character collection could not be loaded."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();

    return () => {
      active = false;
    };
  }, [collectionUrl, characterSlug]);

  return (
    <section className="public-characters" id="characters">
      <div className="public-characters-heading">
        <span className="eyebrow">
          {characterSlug ? "A CHARACTER DOSSIER" : "THE PEOPLE OF THIS WORLD"}
        </span>

        {characterSlug ? (
          <>
            <h2>{character?.canonical_name || "Character dossier"}</h2>
            <p>
              A closer look at one of the lives held within {universe.title}.
            </p>
          </>
        ) : (
          <>
            <h2>The Characters<span>.</span></h2>
            <p>
              Meet the people who inhabit {universe.title}, and discover
              the stories, histories and connections that make them who they are.
            </p>
          </>
        )}
      </div>

      {loading ? (
        <div className="public-characters-message">
          <span className="eyebrow">THE ARCHIVE</span>
          <p>Turning the pages...</p>
        </div>
      ) : error ? (
        <div className="public-characters-message" role="alert">
          <p>{error}</p>
          <a href={collectionUrl}>Return to the character collection</a>
        </div>
      ) : characterSlug && character ? (
        <article className="public-character-dossier">
          <a className="public-character-back" href={collectionUrl}>
            ← Back to all characters
          </a>

          <header className="public-character-profile">
            <div className="public-character-portrait">
              {character.profile_picture_url ? (
                <img
                  src={character.profile_picture_url}
                  alt={`Portrait of ${character.canonical_name}`}
                />
              ) : (
                <div className="public-character-no-portrait">
                  <span aria-hidden="true">♙</span>
                  <small>PORTRAIT NOT YET AVAILABLE</small>
                </div>
              )}
            </div>

            <div className="public-character-profile-copy">
              <span className="eyebrow">
                {character.version_name || universe.category || "CHARACTER DOSSIER"}
              </span>
              <h2>{character.canonical_name}</h2>

              {character.aliases.length > 0 && (
                <p className="public-character-aliases">
                  Also known as {character.aliases.join(", ")}
                </p>
              )}

              {(character.summary || character.character_summary) && (
                <p className="public-character-summary">
                  {character.summary || character.character_summary}
                </p>
              )}
            </div>
          </header>

          {character.biography && (
            <section className="public-character-section">
              <span className="eyebrow">THEIR STORY</span>
              <h3>Biography</h3>
              <div className="public-character-prose">
                {character.biography}
              </div>
            </section>
          )}

          {character.appearance_description && (
            <section className="public-character-section">
              <span className="eyebrow">AT A GLANCE</span>
              <h3>Appearance</h3>
              <div className="public-character-prose">
                {character.appearance_description}
              </div>
            </section>
          )}

          <footer className="public-character-dossier-footer">
            <span>THE NIGHTJAR ARCHIVE</span>
            <span>{universe.title}</span>
          </footer>
        </article>
      ) : (
        <>
          {characters.length > 0 ? (
            <>
              <div className="public-characters-count">
                <span>{String(characters.length).padStart(2, "0")}</span>
                <span>
                  {characters.length === 1 ? "CHARACTER" : "CHARACTERS"}
                  {" "}IN THIS COLLECTION
                </span>
              </div>

              <div className="public-character-grid">
                {characters.map((item, index) => (
                  <a
                    className="public-character-card"
                    href={`${collectionUrl}/${encodeURIComponent(item.slug)}`}
                    key={item.id}
                  >
                    <div className="public-character-card-image">
                      {item.profile_picture_url ? (
                        <img
                          src={item.profile_picture_url}
                          alt={`Portrait of ${item.canonical_name}`}
                          loading="lazy"
                        />
                      ) : (
                        <div className="public-character-card-placeholder">
                          <span aria-hidden="true">♙</span>
                        </div>
                      )}
                      <span className="public-character-card-number">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                    </div>

                    <div className="public-character-card-copy">
                      <span className="eyebrow">
                        {item.version_name || "CHARACTER"}
                      </span>
                      <h3>{item.canonical_name}</h3>
                      {item.summary && <p>{item.summary}</p>}
                      <span className="public-character-card-link">
                        OPEN DOSSIER ↗
                      </span>
                    </div>
                  </a>
                ))}
              </div>
            </>
          ) : (
            <div className="public-characters-message">
              <span className="eyebrow">THE COLLECTION IS GROWING</span>
              <h3>No characters have been published here yet.</h3>
              <p>
                The people who inhabit this world will appear here as their
                dossiers are prepared for the archive.
              </p>
            </div>
          )}
        </>
      )}

      <style>{`
        .public-characters {
          padding: 55px 22px 70px;
          color: #3e4938;
        }

        .public-characters-heading {
          max-width: 720px;
          margin: 0 auto 38px;
          text-align: center;
        }

        .public-characters-heading h2 {
          margin: 12px 0;
          font-family: Georgia, serif;
          font-size: clamp(2.2rem, 6vw, 3.7rem);
          font-weight: 400;
          line-height: 1.1;
        }

        .public-characters-heading h2 span {
          color: #89967b;
        }

        .public-characters-heading p {
          max-width: 570px;
          margin: 0 auto;
          color: #697061;
          font-family: Georgia, serif;
          font-size: 1rem;
          line-height: 1.7;
        }

        .public-characters-message {
          max-width: 620px;
          margin: 35px auto;
          padding: 45px 25px;
          border: 1px solid #c7c8b8;
          background: #e8e8dc;
          text-align: center;
        }

        .public-characters-message h3 {
          font-family: Georgia, serif;
          font-size: 1.55rem;
          font-weight: 400;
        }

        .public-characters-message p {
          color: #697061;
          font-family: Georgia, serif;
          line-height: 1.7;
        }

        .public-characters-message a {
          display: inline-block;
          margin-top: 12px;
          color: #53634b;
          font-size: .7rem;
          letter-spacing: .12em;
          text-decoration: none;
          text-transform: uppercase;
        }

        .public-characters-count {
          display: flex;
          align-items: baseline;
          gap: 12px;
          margin: 0 0 20px;
          padding-bottom: 13px;
          border-bottom: 1px solid #c7c8b8;
          color: #7b826f;
          font-size: .58rem;
          letter-spacing: .17em;
        }

        .public-characters-count span:first-child {
          color: #53634b;
          font-family: Georgia, serif;
          font-size: 1.5rem;
          letter-spacing: 0;
        }

        .public-character-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 17px;
        }

        .public-character-card {
          min-width: 0;
          overflow: hidden;
          border: 1px solid #c7c8b8;
          background: #e8e8dc;
          color: inherit;
          text-decoration: none;
          transition: transform .2s ease, box-shadow .2s ease;
        }

        .public-character-card:hover {
          transform: translateY(-3px);
          box-shadow: 0 8px 22px rgba(45, 55, 39, .09);
        }

        .public-character-card-image {
          position: relative;
          aspect-ratio: 4 / 5;
          overflow: hidden;
          background: #d8d9cb;
        }

        .public-character-card-image img {
          width: 100%;
          height: 100%;
          display: block;
          object-fit: cover;
        }

        .public-character-card-placeholder,
        .public-character-no-portrait {
          width: 100%;
          height: 100%;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 12px;
          color: #829075;
          background: linear-gradient(145deg, #e4e4d8, #d2d5c7);
        }

        .public-character-card-placeholder span {
          font-family: Georgia, serif;
          font-size: 3.5rem;
          opacity: .65;
        }

        .public-character-card-number {
          position: absolute;
          right: 10px;
          bottom: 10px;
          padding: 5px 8px;
          color: #f1f0e7;
          background: rgba(48, 62, 44, .78);
          font-size: .58rem;
          letter-spacing: .12em;
        }

        .public-character-card-copy {
          padding: 17px;
        }

        .public-character-card-copy h3 {
          margin: 8px 0;
          font-family: Georgia, serif;
          font-size: 1.45rem;
          font-weight: 400;
          overflow-wrap: anywhere;
        }

        .public-character-card-copy p {
          margin: 0;
          color: #697061;
          font-family: Georgia, serif;
          font-size: .85rem;
          line-height: 1.6;
        }

        .public-character-card-link {
          display: inline-block;
          margin-top: 19px;
          padding-top: 11px;
          border-top: 1px solid #d0d1c3;
          color: #69765d;
          font-size: .58rem;
          letter-spacing: .14em;
        }

        .public-character-dossier {
          max-width: 900px;
          margin: 0 auto;
        }

        .public-character-back {
          display: inline-block;
          margin: 0 0 25px;
          color: #53634b;
          font-size: .68rem;
          letter-spacing: .12em;
          text-decoration: none;
          text-transform: uppercase;
        }

        .public-character-profile {
          display: grid;
          grid-template-columns: minmax(190px, .75fr) 1.25fr;
          gap: 34px;
          align-items: center;
          padding: 22px;
          border: 1px solid #c7c8b8;
          background: #e8e8dc;
        }

        .public-character-portrait {
          aspect-ratio: 4 / 5;
          overflow: hidden;
          background: #d8d9cb;
        }

        .public-character-portrait img {
          display: block;
          width: 100%;
          height: 100%;
          object-fit: cover;
        }

        .public-character-profile-copy h2 {
          margin: 12px 0;
          font-family: Georgia, serif;
          font-size: clamp(2.1rem, 6vw, 3.8rem);
          font-weight: 400;
          line-height: 1.08;
          overflow-wrap: anywhere;
        }

        .public-character-aliases {
          color: #79806f;
          font-family: Georgia, serif;
          font-size: .9rem;
          font-style: italic;
        }

        .public-character-summary {
          margin-top: 22px;
          color: #596052;
          font-family: Georgia, serif;
          font-size: 1.05rem;
          line-height: 1.75;
        }

        .public-character-section {
          margin-top: 28px;
          padding: 30px;
          border: 1px solid #c7c8b8;
          background: #e8e8dc;
        }

        .public-character-section h3 {
          margin: 9px 0 18px;
          font-family: Georgia, serif;
          font-size: 1.8rem;
          font-weight: 400;
        }

        .public-character-prose {
          color: #51594b;
          font-family: Georgia, serif;
          font-size: 1rem;
          line-height: 1.9;
          white-space: pre-wrap;
          overflow-wrap: anywhere;
        }

        .public-character-dossier-footer {
          display: flex;
          justify-content: space-between;
          gap: 15px;
          margin-top: 35px;
          padding-top: 14px;
          border-top: 1px solid #c7c8b8;
          color: #818775;
          font-size: .56rem;
          letter-spacing: .15em;
          text-transform: uppercase;
        }

        @media (max-width: 680px) {
          .public-characters {
            padding: 40px 15px 52px;
          }

          .public-character-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 11px;
          }

          .public-character-card-copy {
            padding: 12px;
          }

          .public-character-card-copy h3 {
            font-size: 1.2rem;
          }

          .public-character-card-copy p {
            font-size: .78rem;
          }

          .public-character-profile {
            grid-template-columns: 1fr;
            gap: 22px;
            padding: 15px;
          }

          .public-character-portrait {
            width: min(100%, 340px);
            margin: 0 auto;
          }

          .public-character-profile-copy {
            padding: 5px 4px 10px;
          }

          .public-character-section {
            padding: 23px 19px;
          }

          .public-character-dossier-footer {
            flex-direction: column;
          }
        }

        @media (max-width: 370px) {
          .public-character-grid {
            grid-template-columns: 1fr;
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .public-character-card {
            transition: none;
          }

          .public-character-card:hover {
            transform: none;
          }
        }
      `}</style>
    </section>
  );
}
