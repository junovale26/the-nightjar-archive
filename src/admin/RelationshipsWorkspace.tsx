import { useCallback, useEffect, useMemo, useState } from "react";
import "./relationships.css";

type Universe = { id: string; title: string; slug?: string | null };
type CharacterVersion = {
  id: string;
  record_id?: string;
  character_id?: string;
  universe_id: string;
  version_name?: string | null;
  canonical_name?: string;
  name?: string;
  title?: string;
  is_primary?: boolean | number;
};
type Character = {
  id: string;
  record_id?: string;
  canonical_name?: string;
  name?: string;
  title?: string;
  versions?: CharacterVersion[];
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
  sort_order: number;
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
};
type EditorDraft = {
  universe_id: string;
  character_a_version_id: string;
  character_b_version_id: string;
  title: string;
  notes: string;
  perspectives: Perspective[];
};

const blankStrand = (): Strand => ({
  relationship_type: "other",
  custom_label: "",
  color: "#8a927b",
  intensity: null,
  status: "active",
  visibility: "public",
  description: "",
  sort_order: 0,
});
const blankPerspective = (from = "", to = ""): Perspective => ({
  perspective_character_version_id: from,
  other_character_version_id: to,
  perspective_mode: "independent",
  notes: "",
  strands: [blankStrand()],
});
const blankDraft = (universeId = ""): EditorDraft => ({
  universe_id: universeId,
  character_a_version_id: "",
  character_b_version_id: "",
  title: "",
  notes: "",
  perspectives: [],
});

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    ...options,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...options.headers },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || data.message || `Request failed (${response.status})`);
  return data as T;
}

function versionId(version: CharacterVersion) {
  return version.id || version.record_id || "";
}
function characterLabel(character: Character) {
  return character.canonical_name || character.name || character.title || "Unnamed character";
}

export default function RelationshipsWorkspace() {
  const [universes, setUniverses] = useState<Universe[]>([]);
  const [characters, setCharacters] = useState<Character[]>([]);
  const [versions, setVersions] = useState<CharacterVersion[]>([]);
  const [relationships, setRelationships] = useState<Relationship[]>([]);
  const [selectedUniverse, setSelectedUniverse] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<EditorDraft>(blankDraft());
  const [historyFor, setHistoryFor] = useState<Relationship | null>(null);

  const characterName = useCallback((id: string) => {
    const version = versions.find((item) => versionId(item) === id);
    if (!version) return "Unknown character";
    const parent = characters.find((item) => (item.record_id || item.id) === (version.character_id || ""));
    return version.version_name || (parent ? characterLabel(parent) : version.canonical_name || version.name || version.title || "Character");
  }, [characters, versions]);

  const loadRelationships = useCallback(async (universeId: string) => {
    if (!universeId) { setRelationships([]); return; }
    const result = await request<{ relationships: Relationship[] }>(`/admin/api/relationships?universe_id=${encodeURIComponent(universeId)}`);
    setRelationships(result.relationships || []);
  }, []);

  const loadBase = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [universeResult, characterResult] = await Promise.all([
        request<{ universes: Universe[] }>("/admin/api/universes"),
        request<{ characters: Character[] }>("/admin/api/characters"),
      ]);
      const nextUniverses = universeResult.universes || [];
      const nextCharacters = characterResult.characters || [];
      setUniverses(nextUniverses);
      setCharacters(nextCharacters);
      const detailResults = await Promise.all(nextCharacters.map(async (character) => {
        const id = character.record_id || character.id;
        try {
          const result = await request<{ character: Character }>(`/admin/api/characters/${encodeURIComponent(id)}`);
          return result.character?.versions || [];
        } catch { return []; }
      }));
      const allVersions = detailResults.flat();
      setVersions(allVersions);
      const initialUniverse = nextUniverses[0]?.id || "";
      setSelectedUniverse(initialUniverse);
      if (!initialUniverse) setRelationships([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load relationships workspace.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void loadBase(); }, [loadBase]);

  useEffect(() => {
    if (!selectedUniverse) return;
    let active = true;
    setLoading(true);
    request<{ relationships: Relationship[] }>(`/admin/api/relationships?universe_id=${encodeURIComponent(selectedUniverse)}`)
      .then((result) => { if (active) setRelationships(result.relationships || []); })
      .catch((err) => { if (active) setError(err instanceof Error ? err.message : "Could not load relationships."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [selectedUniverse]);

  const universeVersions = useMemo(
    () => versions.filter((version) => version.universe_id === selectedUniverse),
    [versions, selectedUniverse],
  );

  const filteredRelationships = useMemo(() => {
    const query = search.trim().toLowerCase();
    return relationships.filter((relationship) => {
      const names = [characterName(relationship.character_a_version_id), characterName(relationship.character_b_version_id), relationship.title || "", relationship.notes || ""].join(" ").toLowerCase();
      const statusMatches = statusFilter === "all" || relationship.perspectives.some((perspective) => perspective.strands.some((strand) => strand.status === statusFilter));
      return (!query || names.includes(query)) && statusMatches;
    });
  }, [relationships, search, statusFilter, characterName]);

  function openNew() {
    setEditingId(null);
    setDraft(blankDraft(selectedUniverse));
    setError("");
    setEditorOpen(true);
  }

  function openEdit(relationship: Relationship) {
    setEditingId(relationship.id);
    setDraft({
      universe_id: relationship.universe_id,
      character_a_version_id: relationship.character_a_version_id,
      character_b_version_id: relationship.character_b_version_id,
      title: relationship.title || "",
      notes: relationship.notes || "",
      perspectives: relationship.perspectives.map((perspective) => ({
        ...perspective,
        strands: perspective.strands.map((strand) => ({ ...blankStrand(), ...strand })),
      })),
    });
    setError("");
    setEditorOpen(true);
  }

  function updateDraft(patch: Partial<EditorDraft>) {
    setDraft((current) => ({ ...current, ...patch }));
  }

  function chooseCharacters(a: string, b: string) {
    const perspectives: Perspective[] = [];
    if (a && b && a !== b) {
      perspectives.push(blankPerspective(a, b));
      perspectives.push(blankPerspective(b, a));
    }
    updateDraft({ character_a_version_id: a, character_b_version_id: b, perspectives });
  }

  function addPerspective() {
    const candidates = universeVersions.filter((item) => {
      const id = versionId(item);
      return id !== draft.character_a_version_id && id !== draft.character_b_version_id;
    });
    if (!candidates.length) return;
    const from = versionId(candidates[0]);
    const to = draft.character_a_version_id || draft.character_b_version_id;
    if (!to) return;
    updateDraft({ perspectives: [...draft.perspectives, blankPerspective(from, to)] });
  }

  function updatePerspective(index: number, patch: Partial<Perspective>) {
    updateDraft({ perspectives: draft.perspectives.map((item, i) => i === index ? { ...item, ...patch } : item) });
  }
  function updateStrand(perspectiveIndex: number, strandIndex: number, patch: Partial<Strand>) {
    updateDraft({ perspectives: draft.perspectives.map((perspective, i) => i !== perspectiveIndex ? perspective : {
      ...perspective,
      strands: perspective.strands.map((strand, j) => j === strandIndex ? { ...strand, ...patch } : strand),
    }) });
  }
  function addStrand(index: number) {
    updateDraft({ perspectives: draft.perspectives.map((perspective, i) => i === index ? { ...perspective, strands: [...perspective.strands, blankStrand()] } : perspective) });
  }
  function removeStrand(pi: number, si: number) {
    updateDraft({ perspectives: draft.perspectives.map((perspective, i) => i === pi ? { ...perspective, strands: perspective.strands.filter((_, j) => j !== si) } : perspective) });
  }

  async function saveRelationship() {
    if (!draft.universe_id || !draft.character_a_version_id || !draft.character_b_version_id || draft.character_a_version_id === draft.character_b_version_id) {
      setError("Choose two different characters in the same universe."); return;
    }
    const perspectives = draft.perspectives.filter((item) => item.perspective_character_version_id && item.other_character_version_id).map((item) => ({
      perspective_character_version_id: item.perspective_character_version_id,
      other_character_version_id: item.other_character_version_id,
      perspective_mode: item.perspective_mode,
      notes: item.notes,
      strands: item.strands.map((strand, index) => ({
        id: strand.id,
        relationship_type: strand.relationship_type,
        custom_label: strand.custom_label,
        color: strand.color,
        intensity: strand.intensity === null || Number.isNaN(Number(strand.intensity)) ? null : Number(strand.intensity),
        status: strand.status,
        visibility: strand.visibility,
        description: strand.description,
        sort_order: index,
      })),
    }));
    if (!perspectives.length) { setError("Add at least one relationship perspective."); return; }
    setSaving(true); setError("");
    try {
      const payload = { ...draft, perspectives };
      if (editingId) {
        await request(`/admin/api/relationships/${editingId}`, { method: "PATCH", body: JSON.stringify(payload) });
      } else {
        await request("/admin/api/relationships", { method: "POST", body: JSON.stringify(payload) });
      }
      setEditorOpen(false);
      await loadRelationships(selectedUniverse);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save relationship.");
    } finally { setSaving(false); }
  }

  async function deleteRelationship(relationship: Relationship) {
    const first = characterName(relationship.character_a_version_id);
    const second = characterName(relationship.character_b_version_id);
    if (!window.confirm(`Delete the relationship between ${first} and ${second}? Its perspectives, strands and history will also be deleted.`)) return;
    try {
      await request(`/admin/api/relationships/${relationship.id}`, { method: "DELETE" });
      if (historyFor?.id === relationship.id) setHistoryFor(null);
      await loadRelationships(selectedUniverse);
    } catch (err) { setError(err instanceof Error ? err.message : "Could not delete relationship."); }
  }

  const fieldStyle = { display: "grid", gap: 6 } as const;
  const inputStyle = { width: "100%", boxSizing: "border-box" as const, padding: "10px 11px", border: "1px solid #c9c9c0", borderRadius: 7, background: "#fff", color: "#292d25", font: "inherit" };
  const buttonStyle = { padding: "9px 13px", border: "1px solid #aeb5a5", borderRadius: 7, background: "#f5f4ec", color: "#30382d", cursor: "pointer", font: "inherit" };

  return <section className="relationships-workspace">
    <header className="relationships-header">
      <div><span className="relationships-eyebrow">UNIVERSE DATABASE</span><h2>Relationships</h2><p>Build connections from each characterâs perspective, with multiple strands and a record of how they change.</p></div>
      <button type="button" onClick={openNew} disabled={!selectedUniverse || universeVersions.length < 2}>ï¼ New relationship</button>
    </header>

    {error && <p role="alert" className="relationships-error">{error}</p>}

    <div className="relationships-toolbar">
      <label>Universe<select value={selectedUniverse} onChange={(event) => { setSelectedUniverse(event.target.value); setHistoryFor(null); }}>
        <option value="">Choose a universe</option>{universes.map((universe) => <option key={universe.id} value={universe.id}>{universe.title}</option>)}
      </select></label>
      <label>Search<input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search characters or notesâ¦" /></label>
      <label>Status<select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">All strands</option><option value="active">Active</option><option value="ended">Ended</option></select></label>
    </div>

    {loading ? <p>Loading relationshipsâ¦</p> : !selectedUniverse ? <p>Create a universe and add at least two character versions before building relationships.</p> : !filteredRelationships.length ? <div className="relationships-empty"><h3>No relationships found</h3><p>{relationships.length ? "Try changing your search or status filter." : "Start connecting characters in this universe."}</p></div> : <div className="relationships-grid">
      {filteredRelationships.map((relationship) => <article className="relationship-card" key={relationship.id}>
        <div className="relationship-card-heading"><div><span className="relationships-eyebrow">CONNECTION</span><h3>{relationship.title || `${characterName(relationship.character_a_version_id)} & ${characterName(relationship.character_b_version_id)}`}</h3><p>{characterName(relationship.character_a_version_id)} â {characterName(relationship.character_b_version_id)}</p></div></div>
        {relationship.notes && <p className="relationship-card-notes">{relationship.notes}</p>}
        <div className="relationship-perspectives-list">
          {relationship.perspectives.map((perspective) => <div className="relationship-perspective" key={perspective.id || perspective.perspective_character_version_id}>
            <strong>{characterName(perspective.perspective_character_version_id)} <span aria-hidden="true">â</span> {characterName(perspective.other_character_version_id)}</strong>
            {perspective.notes && <p>{perspective.notes}</p>}
            <div className="relationship-strands">{perspective.strands.map((strand, index) => <div className="relationship-strand" key={strand.id || index}>
              <span className="relationship-strand-swatch" style={{ background: strand.color || "#8a927b" }} />
              <span><b>{strand.custom_label || strand.relationship_type}</b><small>{strand.status} Â· {strand.visibility}{strand.intensity !== null ? ` Â· ${strand.intensity}%` : ""}</small></span>
            </div>)}</div>
          </div>)}
        </div>
        <div className="relationship-card-actions">
          <button type="button" onClick={() => setHistoryFor(historyFor?.id === relationship.id ? null : relationship)}>History</button>
          <button type="button" onClick={() => openEdit(relationship)}>Edit</button>
          <button type="button" onClick={() => void deleteRelationship(relationship)}>Delete</button>
        </div>
        {historyFor?.id === relationship.id && <RelationshipHistoryPanel relationship={relationship} characterName={characterName} onClose={() => setHistoryFor(null)} />}
      </article>)}
    </div>}

    {editorOpen && <div className="relationship-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditorOpen(false); }}>
      <section className="relationship-editor" role="dialog" aria-modal="true" aria-labelledby="relationship-editor-title">
        <header className="relationship-editor-header"><div><span className="relationships-eyebrow">RELATIONSHIP BUILDER</span><h2 id="relationship-editor-title">{editingId ? "Edit relationship" : "Create relationship"}</h2></div><button type="button" onClick={() => setEditorOpen(false)} aria-label="Close editor">Ã</button></header>
        <div className="relationship-editor-body">
          <div className="relationship-editor-grid">
            <label style={fieldStyle}>First character<select style={inputStyle} value={draft.character_a_version_id} disabled={!!editingId} onChange={(event) => chooseCharacters(event.target.value, draft.character_b_version_id)}><option value="">Choose characterâ¦</option>{universeVersions.map((version) => <option key={versionId(version)} value={versionId(version)}>{characterName(versionId(version))}</option>)}</select></label>
            <label style={fieldStyle}>Second character<select style={inputStyle} value={draft.character_b_version_id} disabled={!!editingId} onChange={(event) => chooseCharacters(draft.character_a_version_id, event.target.value)}><option value="">Choose characterâ¦</option>{universeVersions.map((version) => <option key={versionId(version)} value={versionId(version)}>{characterName(versionId(version))}</option>)}</select></label>
          </div>
          <label style={fieldStyle}>Display title <input style={inputStyle} value={draft.title} onChange={(event) => updateDraft({ title: event.target.value })} placeholder="Optional connection title" /></label>
          <label style={fieldStyle}>Overall notes <textarea style={inputStyle} rows={3} value={draft.notes} onChange={(event) => updateDraft({ notes: event.target.value })} placeholder="General context for this connectionâ¦" /></label>
          <div className="relationship-editor-section-heading"><div><h3>Perspectives</h3><p>Each direction can have its own feelings, labels and history.</p></div><button type="button" style={buttonStyle} onClick={addPerspective} disabled={universeVersions.length < 3}>ï¼ Add perspective</button></div>
          {draft.perspectives.map((perspective, pi) => <section className="relationship-perspective-editor" key={`${perspective.perspective_character_version_id}-${pi}`}>
            <div className="relationship-editor-grid">
              <label style={fieldStyle}>Perspective belongs to<select style={inputStyle} value={perspective.perspective_character_version_id} onChange={(event) => updatePerspective(pi, { perspective_character_version_id: event.target.value })}>{universeVersions.map((version) => <option key={versionId(version)} value={versionId(version)}>{characterName(versionId(version))}</option>)}</select></label>
              <label style={fieldStyle}>About<select style={inputStyle} value={perspective.other_character_version_id} onChange={(event) => updatePerspective(pi, { other_character_version_id: event.target.value })}>{universeVersions.filter((version) => versionId(version) !== perspective.perspective_character_version_id).map((version) => <option key={versionId(version)} value={versionId(version)}>{characterName(versionId(version))}</option>)}</select></label>
            </div>
            <label style={fieldStyle}>Perspective relationship<select style={inputStyle} value={perspective.perspective_mode} onChange={(event) => updatePerspective(pi, { perspective_mode: event.target.value as Perspective["perspective_mode"] })}><option value="independent">Independent perspective</option><option value="paired">Paired perspective</option></select></label>
            <label style={fieldStyle}>Perspective notes<textarea style={inputStyle} rows={2} value={perspective.notes} onChange={(event) => updatePerspective(pi, { notes: event.target.value })} placeholder="What does this character think or feel?" /></label>
            <h4>Relationship strands</h4>
            {perspective.strands.map((strand, si) => <div className="relationship-strand-editor" key={strand.id || si}>
              <div className="relationship-editor-grid">
                <label style={fieldStyle}>Type<select style={inputStyle} value={strand.relationship_type} onChange={(event) => updateStrand(pi, si, { relationship_type: event.target.value })}><option value="family">Family</option><option value="romantic">Romantic</option><option value="friendship">Friendship</option><option value="conflict">Conflict</option><option value="professional">Professional</option><option value="other">Other</option></select></label>
                <label style={fieldStyle}>Custom label<input style={inputStyle} value={strand.custom_label} onChange={(event) => updateStrand(pi, si, { custom_label: event.target.value })} placeholder="e.g. reluctant allies" /></label>
              </div>
              <div className="relationship-editor-grid">
                <label style={fieldStyle}>Colour<input style={inputStyle} type="color" value={strand.color || "#8a927b"} onChange={(event) => updateStrand(pi, si, { color: event.target.value })} /></label>
                <label style={fieldStyle}>Intensity (0â100)<input style={inputStyle} type="number" min="0" max="100" value={strand.intensity ?? ""} onChange={(event) => updateStrand(pi, si, { intensity: event.target.value === "" ? null : Math.max(0, Math.min(100, Number(event.target.value))) })} placeholder="Optional" /></label>
                <label style={fieldStyle}>Status<select style={inputStyle} value={strand.status} onChange={(event) => updateStrand(pi, si, { status: event.target.value as Strand["status"] })}><option value="active">Active</option><option value="ended">Ended</option></select></label>
                <label style={fieldStyle}>Visibility<select style={inputStyle} value={strand.visibility} onChange={(event) => updateStrand(pi, si, { visibility: event.target.value as Strand["visibility"] })}><option value="public">Public</option><option value="private">Private</option></select></label>
              </div>
              <label style={fieldStyle}>Description<textarea style={inputStyle} rows={2} value={strand.description} onChange={(event) => updateStrand(pi, si, { description: event.target.value })} placeholder="Describe this strandâ¦" /></label>
              <button type="button" style={buttonStyle} onClick={() => removeStrand(pi, si)}>Remove strand</button>
            </div>)}
            <button type="button" style={buttonStyle} onClick={() => addStrand(pi)}>ï¼ Add strand</button>
          </section>)}
        </div>
        {error && <p role="alert" className="relationships-error">{error}</p>}
        <footer className="relationship-editor-footer"><button type="button" style={buttonStyle} onClick={() => setEditorOpen(false)}>Cancel</button><button type="button" onClick={() => void saveRelationship()} disabled={saving}>{saving ? "Savingâ¦" : editingId ? "Save changes" : "Create relationship"}</button></footer>
      </section>
    </div>}
  </section>;
}



type HistoryStrand = {
  id?: string;
  relationship_type: string;
  custom_label: string;
};
type HistoryPerspective = {
  perspective_character_version_id: string;
  other_character_version_id: string;
  strands: HistoryStrand[];
};
type HistoryRelationship = { id: string; perspectives: HistoryPerspective[] };
type HistoryEntry = {
  id: string;
  strand_id: string;
  change_type: string;
  change_summary: string | null;
  effective_date: string | null;
  date_precision: "exact" | "approximate" | "year" | "unknown";
  related_record_id: string | null;
  related_record_title?: string | null;
  relationship_type?: string;
  custom_label?: string | null;
  perspective_character_name?: string;
  other_character_name?: string;
};
type HistoryDraft = {
  strand_id: string;
  change_summary: string;
  date_precision: "exact" | "approximate" | "year" | "unknown";
  effective_date: string;
  related_record_id: string;
};

const blankHistoryDraft = (strandId = ""): HistoryDraft => ({
  strand_id: strandId,
  change_summary: "",
  date_precision: "unknown",
  effective_date: "",
  related_record_id: "",
});

function RelationshipHistoryPanel({
  relationship,
  characterName,
  onClose,
}: {
  relationship: HistoryRelationship;
  characterName: (id: string) => string;
  onClose: () => void;
}) {
  const [entries, setEntries] = useState<HistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<HistoryDraft>(blankHistoryDraft());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<HistoryDraft>(blankHistoryDraft());

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await request<{ history: HistoryEntry[] }>(
        `/admin/api/relationships/${relationship.id}/history`,
      );
      setEntries(result.history || []);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load history.");
    } finally {
      setLoading(false);
    }
  }, [relationship.id]);

  useEffect(() => { void load(); }, [load]);

  const strands = relationship.perspectives.flatMap((perspective) =>
    perspective.strands.filter((strand) => strand.id).map((strand) => ({
      ...strand,
      perspectiveName: characterName(perspective.perspective_character_version_id),
      otherName: characterName(perspective.other_character_version_id),
    })),
  );

  function dateLabel(entry: HistoryEntry) {
    if (entry.date_precision === "unknown" || !entry.effective_date) return "Date unknown";
    if (entry.date_precision === "approximate") return `c. ${entry.effective_date}`;
    if (entry.date_precision === "year") return `Year ${entry.effective_date}`;
    return entry.effective_date;
  }

  async function addEntry() {
    if (!draft.strand_id || !draft.change_summary.trim()) {
      setError("Choose a strand and add a summary.");
      return;
    }
    if (draft.date_precision !== "unknown" && !draft.effective_date.trim()) {
      setError("Add a date, or choose Unknown.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await request(`/admin/api/relationships/${relationship.id}/history`, {
        method: "POST",
        body: JSON.stringify({
          strand_id: draft.strand_id,
          change_summary: draft.change_summary.trim(),
          date_precision: draft.date_precision,
          effective_date: draft.date_precision === "unknown" ? null : draft.effective_date.trim(),
          related_record_id: draft.related_record_id.trim() || null,
        }),
      });
      setDraft(blankHistoryDraft());
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add history entry.");
    } finally { setSaving(false); }
  }

  function beginEdit(entry: HistoryEntry) {
    setEditingId(entry.id);
    setEditDraft({
      strand_id: entry.strand_id,
      change_summary: entry.change_summary || "",
      date_precision: entry.date_precision || "unknown",
      effective_date: entry.effective_date || "",
      related_record_id: entry.related_record_id || "",
    });
  }

  async function saveEdit(id: string) {
    if (!editDraft.change_summary.trim()) { setError("A history entry needs a summary."); return; }
    if (editDraft.date_precision !== "unknown" && !editDraft.effective_date.trim()) {
      setError("Add a date, or choose Unknown.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await request(`/admin/api/relationships/${relationship.id}/history/${id}`, {
        method: "PATCH",
        body: JSON.stringify({
          change_summary: editDraft.change_summary.trim(),
          date_precision: editDraft.date_precision,
          effective_date: editDraft.date_precision === "unknown" ? null : editDraft.effective_date.trim(),
          related_record_id: editDraft.related_record_id.trim() || null,
        }),
      });
      setEditingId(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update history entry.");
    } finally { setSaving(false); }
  }

  const fieldStyle = { display: "grid", gap: 6, marginBottom: 12 } as const;
  const inputStyle = { width: "100%", boxSizing: "border-box" as const, padding: "10px", border: "1px solid #c9c9c0", borderRadius: 6, background: "white", color: "#252820", font: "inherit" };
  const buttonStyle = { padding: "8px 12px", border: "1px solid #aeb5a5", borderRadius: 6, background: "#f5f4ec", color: "#30382d", cursor: "pointer", font: "inherit" };

  function editorFields(value: HistoryDraft, setter: (next: HistoryDraft) => void, includeStrand: boolean) {
    return <>
      {includeStrand && <label style={fieldStyle}><span>Relationship strand</span><select style={inputStyle} value={value.strand_id} onChange={(e) => setter({ ...value, strand_id: e.target.value })}>
        <option value="">Choose a strandâ¦</option>
        {strands.map((strand) => <option key={strand.id} value={strand.id}>{strand.perspectiveName} â {strand.otherName} Â· {strand.custom_label || strand.relationship_type}</option>)}
      </select></label>}
      <label style={fieldStyle}><span>What happened?</span><textarea style={inputStyle} rows={3} value={value.change_summary} onChange={(e) => setter({ ...value, change_summary: e.target.value })} placeholder="Describe the milestone or changeâ¦" /></label>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 12 }}>
        <label style={fieldStyle}><span>Date precision</span><select style={inputStyle} value={value.date_precision} onChange={(e) => setter({ ...value, date_precision: e.target.value as HistoryDraft["date_precision"] })}>
          <option value="exact">Exact date</option><option value="approximate">Approximate</option><option value="year">Year only</option><option value="unknown">Unknown</option>
        </select></label>
        {value.date_precision !== "unknown" && <label style={fieldStyle}><span>Date / date description</span><input style={inputStyle} value={value.effective_date} onChange={(e) => setter({ ...value, effective_date: e.target.value })} placeholder="YYYY-MM-DD, circa 1899, spring 1899â¦" /></label>}
      </div>
      <label style={fieldStyle}><span>Linked archive record ID <small>(optional)</small></span><input style={inputStyle} value={value.related_record_id} onChange={(e) => setter({ ...value, related_record_id: e.target.value })} placeholder="Paste an archive record ID" /></label>
    </>;
  }

  return <section className="relationship-history-panel" style={{ marginTop: 18, padding: 16, border: "1px solid #d4d5ca", borderRadius: 10, background: "#fbfaf5" }}>
    <header style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, marginBottom: 14 }}>
      <div><span className="relationships-eyebrow">RELATIONSHIP RECORD</span><h3 style={{ margin: "4px 0" }}>History &amp; milestones</h3><p style={{ margin: 0 }}>Automatic change records and manually added events, kept together.</p></div>
      <button type="button" style={buttonStyle} onClick={onClose}>Close</button>
    </header>
    {error && <p role="alert" style={{ padding: 10, background: "#f8e9e5", borderRadius: 6 }}>{error}</p>}
    {loading ? <p>Loading historyâ¦</p> : <>
      <div style={{ display: "grid", gap: 10, marginBottom: 20 }}>
        {!entries.length && <p>No history has been recorded for this relationship yet.</p>}
        {entries.map((entry) => <article key={entry.id} style={{ padding: 12, border: "1px solid #deded4", borderRadius: 8, background: "white" }}>
          {editingId === entry.id ? <>
            {editorFields(editDraft, setEditDraft, false)}
            <div style={{ display: "flex", gap: 8 }}><button type="button" style={buttonStyle} onClick={() => setEditingId(null)}>Cancel</button><button type="button" style={buttonStyle} disabled={saving} onClick={() => void saveEdit(entry.id)}>{saving ? "Savingâ¦" : "Save entry"}</button></div>
          </> : <>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}><strong>{entry.change_summary || entry.change_type}</strong><span>{dateLabel(entry)}</span></div>
            <p style={{ margin: "8px 0", color: "#666b60", fontSize: 13 }}>{entry.perspective_character_name ? `${entry.perspective_character_name} â ${entry.other_character_name}` : "Relationship history"} Â· {entry.custom_label || entry.relationship_type || "Strand"} Â· {entry.change_type}</p>
            {entry.related_record_id && <p style={{ margin: "6px 0", fontSize: 13 }}>Linked record: {entry.related_record_title || entry.related_record_id}</p>}
            <button type="button" style={buttonStyle} onClick={() => beginEdit(entry)}>Edit details</button>
          </>}
        </article>)}
      </div>
      <div style={{ borderTop: "1px solid #d4d5ca", paddingTop: 16 }}>
        <h4 style={{ marginTop: 0 }}>Add a historical event</h4>
        <p>Record an important moment even if it did not change the current relationship settings.</p>
        {editorFields(draft, setDraft, true)}
        <button type="button" style={buttonStyle} disabled={saving} onClick={() => void addEntry()}>{saving ? "Addingâ¦" : "Add to history"}</button>
      </div>
    </>}
  </section>;
}