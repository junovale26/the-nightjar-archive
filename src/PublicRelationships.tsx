
import { useEffect, useMemo, useState } from "react";
import "./public-relationships.css";

interface PublicCharacter {
  id: string;
  slug: string;
  name: string;
  profile_picture_url: string | null;
}

interface PublicStrand {
  id: string;
  relationship_type: string;
  custom_label: string | null;
  color: string | null;
  intensity: number | null;
  status: string;
  description: string | null;
  sort_order: number;
}

interface PublicPerspective {
  id: string;
  perspective_character_version_id: string;
  other_character_version_id: string;
  strands: PublicStrand[];
}

interface PublicConnection {
  id: string;
  character_a_version_id: string;
  character_b_version_id: string;
  perspectives: PublicPerspective[];
}

interface RelationshipsResponse {
  status: string;
  universe: {
    id: string;
    title: string;
    slug: string;
  };
  characters: PublicCharacter[];
  relationships: PublicConnection[];
  total: number;
}

interface GraphPoint {
  x: number;
  y: number;
}

interface SelectedStrand {
  strand: PublicStrand;
  perspective: PublicPerspective;
  connection: PublicConnection;
}

const WIDTH = 1000;
const HEIGHT = 760;
const NODE_RADIUS = 34;
const DEFAULT_LINE = "#85877f";

function makePositions(characters: PublicCharacter[]) {
  const positions: Record<string, GraphPoint> = {};
  const count = characters.length;

  characters.forEach((character, index) => {
    const angle = (Math.PI * 2 * index) / Math.max(count, 1) - Math.PI / 2;
    const radius = count <= 2 ? 150 : count <= 5 ? 235 : 285;

    positions[character.id] = {
      x: WIDTH / 2 + Math.cos(angle) * radius,
      y: HEIGHT / 2 + Math.sin(angle) * radius,
    };
  });

  return positions;
}

function strandLabel(strand: PublicStrand) {
  return strand.custom_label?.trim() || strand.relationship_type;
}

export default function PublicRelationships({
  universeSlug,
}: {
  universeSlug: string;
}) {
  const [data, setData] = useState<RelationshipsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [keyOpen, setKeyOpen] = useState(true);
  const [selected, setSelected] = useState<SelectedStrand | null>(null);
  const [selectedCharacter, setSelectedCharacter] = useState<string | null>(null);
  const [positions, setPositions] = useState<Record<string, GraphPoint>>({});
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState<string | null>(null);
  const [movingCanvas, setMovingCanvas] = useState(false);
  const [pointerStart, setPointerStart] = useState<GraphPoint | null>(null);

  useEffect(() => {
    let active = true;

    async function loadRelationships() {
      setLoading(true);
      setError("");

      try {
        const response = await fetch(
          `/api/public/universes/${encodeURIComponent(universeSlug)}/relationships`,
        );

        if (!response.ok) {
          throw new Error("The relationship collection could not be loaded.");
        }

        const result = await response.json() as RelationshipsResponse;

        if (!active) return;

        setData(result);
        setPositions(makePositions(result.characters || []));
      } catch {
        if (active) {
          setError("The relationship web could not be loaded just now.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadRelationships();

    return () => {
      active = false;
    };
  }, [universeSlug]);

  const characters = data?.characters || [];
  const relationships = data?.relationships || [];

  const characterMap = useMemo(
    () => new Map(characters.map((character) => [character.id, character])),
    [characters],
  );

  function characterName(id: string) {
    return characterMap.get(id)?.name || "Unknown character";
  }

  function startNodeDrag(
    event: React.PointerEvent<SVGGElement>,
    characterId: string,
  ) {
    event.stopPropagation();
    setDragging(characterId);
    setSelectedCharacter(characterId);
    setSelected(null);
    setMovingCanvas(false);
    setPointerStart({
      x: event.clientX,
      y: event.clientY,
    });
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveNode(event: React.PointerEvent<SVGGElement>) {
    if (!dragging || !pointerStart) return;

    const dx = (event.clientX - pointerStart.x) / scale;
    const dy = (event.clientY - pointerStart.y) / scale;

    setPositions((current) => ({
      ...current,
      [dragging]: {
        x: current[dragging].x + dx,
        y: current[dragging].y + dy,
      },
    }));

    setPointerStart({
      x: event.clientX,
      y: event.clientY,
    });
  }

  function endNodeDrag() {
    setDragging(null);
    setPointerStart(null);
  }

  function startCanvasMove(event: React.PointerEvent<SVGSVGElement>) {
    if ((event.target as Element).closest(".relationship-node")) return;

    setSelected(null);
    setSelectedCharacter(null);
    setMovingCanvas(true);
    setPointerStart({
      x: event.clientX,
      y: event.clientY,
    });
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveCanvas(event: React.PointerEvent<SVGSVGElement>) {
    if (!movingCanvas || !pointerStart) return;

    setOffset((current) => ({
      x: current.x + event.clientX - pointerStart.x,
      y: current.y + event.clientY - pointerStart.y,
    }));

    setPointerStart({
      x: event.clientX,
      y: event.clientY,
    });
  }

  function endCanvasMove() {
    setMovingCanvas(false);
    setPointerStart(null);
  }

  function changeZoom(amount: number) {
    setScale((current) => Math.min(2.5, Math.max(0.55, current + amount)));
  }

  function resetView() {
    setScale(1);
    setOffset({ x: 0, y: 0 });
    setSelected(null);
    setSelectedCharacter(null);
  }

  if (loading) {
    return (
      <section className="public-relationships">
        <p className="relationship-message">Tracing the connections…</p>
      </section>
    );
  }

  if (error) {
    return (
      <section className="public-relationships">
        <p className="relationship-message">{error}</p>
      </section>
    );
  }

  if (!data || characters.length === 0 || relationships.length === 0) {
    return (
      <section className="public-relationships">
        <p className="relationship-message">
          No public relationships have been added to this collection yet.
        </p>
      </section>
    );
  }

  return (
    <section className="public-relationships">
      <div className="relationship-key">
        <button
          className="relationship-key-toggle"
          onClick={() => setKeyOpen((current) => !current)}
          aria-expanded={keyOpen}
        >
          <span>KEY</span>
          <span>{keyOpen ? "⌃" : "⌄"}</span>
        </button>

        {keyOpen && (
          <div className="relationship-key-content">
            <span className="relationship-key-item">
              <i style={{ background: DEFAULT_LINE }} />
              Undefined colour
            </span>
            <span className="relationship-key-note">
              Defined relationships use their assigned colours.
            </span>
          </div>
        )}
      </div>

      <div className="relationship-graph-wrap">
        <div className="relationship-graph-controls">
          <button onClick={() => changeZoom(0.15)} aria-label="Zoom in">+</button>
          <button onClick={() => changeZoom(-0.15)} aria-label="Zoom out">−</button>
          <button onClick={resetView} aria-label="Reset graph view">↺</button>
        </div>

        <svg
          className="relationship-graph"
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          role="group"
          aria-label="Interactive character relationship graph"
          onPointerDown={startCanvasMove}
          onPointerMove={moveCanvas}
          onPointerUp={endCanvasMove}
          onPointerCancel={endCanvasMove}
        >
          <g transform={`translate(${offset.x} ${offset.y}) scale(${scale})`}>
            {relationships.flatMap((connection) => {
              const a = positions[connection.character_a_version_id];
              const b = positions[connection.character_b_version_id];

              if (!a || !b) return [];

              return connection.perspectives.flatMap((perspective) =>
                perspective.strands.map((strand, index) => {
                  const from = positions[perspective.perspective_character_version_id];
                  const to = positions[perspective.other_character_version_id];

                  if (!from || !to) return null;

                  const dx = to.x - from.x;
                  const dy = to.y - from.y;
                  const length = Math.sqrt(dx * dx + dy * dy) || 1;
                  const offsetAmount = (index - (perspective.strands.length - 1) / 2) * 13;
                  const curveX = (from.x + to.x) / 2 - (dy / length) * offsetAmount;
                  const curveY = (from.y + to.y) / 2 + (dx / length) * offsetAmount;
                  const path = `M ${from.x} ${from.y} Q ${curveX} ${curveY} ${to.x} ${to.y}`;
                  const isSelected = selected?.strand.id === strand.id;
                  const isDimmed =
                    (selected !== null && !isSelected) ||
                    (selectedCharacter !== null &&
                      selectedCharacter !== perspective.perspective_character_version_id &&
                      selectedCharacter !== perspective.other_character_version_id);

                  return (
                    <g key={strand.id}>
                      <path
                        d={path}
                        className="relationship-line-hit"
                        onClick={(event) => {
                          event.stopPropagation();
                          setSelected({ strand, perspective, connection });
                          setSelectedCharacter(null);
                        }}
                      />
                      <path
                        d={path}
                        className={`relationship-line ${isSelected ? "is-selected" : ""}`}
                        style={{
                          stroke: strand.color?.trim() || DEFAULT_LINE,
                          opacity: isDimmed ? 0.13 : 1,
                        }}
                      />
                    </g>
                  );
                }),
              );
            })}

            {characters.map((character) => {
              const point = positions[character.id];
              if (!point) return null;

              const isSelected = selectedCharacter === character.id;
              const isDimmed =
                selected !== null &&
                character.id !== selected.perspective.perspective_character_version_id &&
                character.id !== selected.perspective.other_character_version_id;

              return (
                <g
                  key={character.id}
                  className="relationship-node"
                  transform={`translate(${point.x} ${point.y})`}
                  onPointerDown={(event) => startNodeDrag(event, character.id)}
                  onPointerMove={moveNode}
                  onPointerUp={endNodeDrag}
                  onPointerCancel={endNodeDrag}
                  onClick={() => {
                    setSelectedCharacter(character.id);
                    setSelected(null);
                  }}
                  style={{
                    opacity: isDimmed ? 0.25 : 1,
                    cursor: dragging === character.id ? "grabbing" : "grab",
                  }}
                >
                  <circle
                    r={NODE_RADIUS + (isSelected ? 5 : 0)}
                    className="relationship-node-ring"
                  />
                  {character.profile_picture_url ? (
                    <>
                      <defs>
                        <clipPath id={`portrait-${character.id.replace(/[^a-zA-Z0-9]/g, "")}`}>
                          <circle r={NODE_RADIUS - 3} />
                        </clipPath>
                      </defs>
                      <image
                        href={character.profile_picture_url}
                        x={-NODE_RADIUS + 3}
                        y={-NODE_RADIUS + 3}
                        width={(NODE_RADIUS - 3) * 2}
                        height={(NODE_RADIUS - 3) * 2}
                        preserveAspectRatio="xMidYMid slice"
                        clipPath={`url(#portrait-${character.id.replace(/[^a-zA-Z0-9]/g, "")})`}
                      />
                    </>
                  ) : (
                    <text className="relationship-node-initial">
                      {character.name.charAt(0).toUpperCase()}
                    </text>
                  )}
                  <text
                    className="relationship-node-name"
                    y={NODE_RADIUS + 23}
                  >
                    {character.name}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>
      </div>

      {selected && (
        <div className="relationship-detail">
          <button
            className="relationship-detail-close"
            onClick={() => setSelected(null)}
            aria-label="Close relationship details"
          >
            ×
          </button>

          <span className="relationship-detail-eyebrow">RELATIONSHIP</span>
          <h3>{strandLabel(selected.strand)}</h3>

          <p className="relationship-detail-pair">
            {characterName(selected.perspective.perspective_character_version_id)}
            <span> → </span>
            {characterName(selected.perspective.other_character_version_id)}
          </p>

          {selected.strand.status && (
            <p className="relationship-detail-status">
              {selected.strand.status}
            </p>
          )}

          {selected.strand.description && (
            <p className="relationship-detail-description">
              {selected.strand.description}
            </p>
          )}
        </div>
      )}

      {selectedCharacter && (
        <div className="relationship-detail">
          <button
            className="relationship-detail-close"
            onClick={() => setSelectedCharacter(null)}
            aria-label="Close character details"
          >
            ×
          </button>
          <span className="relationship-detail-eyebrow">CHARACTER</span>
          <h3>{characterName(selectedCharacter)}</h3>
          <p className="relationship-detail-description">
            Select one of their connections to explore the relationship.
          </p>
        </div>
      )}

      <p className="relationship-graph-caption">
        DRAG TO EXPLORE · SELECT A CONNECTION TO READ MORE
      </p>
    </section>
  );
}
