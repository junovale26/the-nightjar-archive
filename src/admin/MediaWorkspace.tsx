
import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import "./media.css";

type MediaAsset = {
  id: string;
  original_filename: string;
  display_name: string | null;
  mime_type: string;
  file_extension: string | null;
  file_size_bytes: number;
  asset_type: string;
  processing_status: string;
  alt_text: string | null;
  default_caption: string | null;
  visibility: string;
  is_spoiler: number;
  warnings: string[];
  uploaded_at: string;
  file_url: string;
  metadata_json?: string;
};

type MediaResponse = {
  status: string;
  assets: MediaAsset[];
  pagination?: {
    total: number;
    limit: number;
    offset: number;
  };
  error?: string;
  message?: string;
};

async function apiRequest<T>(
  url: string,
  options?: RequestInit,
): Promise<T> {
  const response = await fetch(url, {
    credentials: "same-origin",
    ...options,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      data.error || data.message || "The request could not be completed.",
    );
  }

  return data as T;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(value: string): string {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString();
}

export default function MediaWorkspace() {
  const fileInput = useRef<HTMLInputElement>(null);

  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [visibilityFilter, setVisibilityFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [displayName, setDisplayName] = useState("");
  const [altText, setAltText] = useState("");
  const [caption, setCaption] = useState("");
  const [credit, setCredit] = useState("");
  const [source, setSource] = useState("");
  const [visibility, setVisibility] = useState("private");
  const [spoiler, setSpoiler] = useState(false);
  const [warnings, setWarnings] = useState("");

  const selectedAsset = useMemo(
    () => assets.find((asset) => asset.id === selectedId) ?? null,
    [assets, selectedId],
  );

  async function loadAssets() {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams();

      if (search.trim()) params.set("q", search.trim());
      if (typeFilter !== "all") params.set("type", typeFilter);
      if (visibilityFilter !== "all") {
        params.set("visibility", visibilityFilter);
      }

      const data = await apiRequest<MediaResponse>(
        `/admin/api/media?${params.toString()}`,
      );

      setAssets(data.assets ?? []);

      if (
        selectedId &&
        !(data.assets ?? []).some((asset) => asset.id === selectedId)
      ) {
        setSelectedId(null);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load media.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAssets();
  }, [search, typeFilter, visibilityFilter]);

  useEffect(() => {
    if (!selectedAsset) {
      setDisplayName("");
      setAltText("");
      setCaption("");
      setCredit("");
      setSource("");
      setVisibility("private");
      setSpoiler(false);
      setWarnings("");
      return;
    }

    setDisplayName(selectedAsset.display_name ?? "");
    setAltText(selectedAsset.alt_text ?? "");
    setCaption(selectedAsset.default_caption ?? "");
    setVisibility(selectedAsset.visibility ?? "private");
    setSpoiler(Boolean(selectedAsset.is_spoiler));
    setWarnings((selectedAsset.warnings ?? []).join("\n"));

    try {
      const metadata = JSON.parse(
        selectedAsset.metadata_json || "{}",
      );
      setCredit(metadata.credit ?? "");
      setSource(metadata.source ?? "");
    } catch {
      setCredit("");
      setSource("");
    }
  }, [selectedId, selectedAsset]);

  async function uploadFile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const file = fileInput.current?.files?.[0];
    if (!file) {
      setError("Choose a file before uploading.");
      return;
    }

    setUploading(true);
    setError("");
    setNotice("");

    try {
      const form = new FormData();
      form.append("file", file);
      form.append("display_name", file.name);
      form.append("visibility", "private");

      const data = await apiRequest<{ asset: MediaAsset }>(
        "/admin/api/media",
        {
          method: "POST",
          body: form,
        },
      );

      await loadAssets();
      setSelectedId(data.asset.id);
      setNotice("Your file has been uploaded.");
      if (fileInput.current) fileInput.current.value = "";
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Upload failed.",
      );
    } finally {
      setUploading(false);
    }
  }

  async function saveChanges(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedAsset) return;

    setSaving(true);
    setError("");
    setNotice("");

    try {
      await apiRequest(
        `/admin/api/media/${encodeURIComponent(selectedAsset.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            display_name: displayName,
            alt_text: altText,
            default_caption: caption,
            credit,
            source,
            visibility,
            is_spoiler: spoiler,
            warnings: warnings
              .split("\n")
              .map((item) => item.trim())
              .filter(Boolean),
          }),
        },
      );

      await loadAssets();
      setNotice("Media details saved.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save changes.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function deleteAsset() {
    if (!selectedAsset) return;

    const confirmed = window.confirm(
      `Delete "${selectedAsset.display_name || selectedAsset.original_filename}"? This cannot be undone.`,
    );

    if (!confirmed) return;

    setError("");
    setNotice("");

    try {
      await apiRequest(
        `/admin/api/media/${encodeURIComponent(selectedAsset.id)}`,
        { method: "DELETE" },
      );

      setSelectedId(null);
      await loadAssets();
      setNotice("Media item deleted.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not delete this file.",
      );
    }
  }

  function renderPreview(asset: MediaAsset) {
    if (asset.asset_type === "image") {
      return (
        <img
          src={asset.file_url}
          alt={asset.alt_text || asset.display_name || ""}
          className="media-preview-image"
        />
      );
    }

    if (asset.asset_type === "audio") {
      return <audio controls src={asset.file_url} />;
    }

    if (asset.asset_type === "video") {
      return <video controls src={asset.file_url} />;
    }

    if (asset.mime_type === "application/pdf") {
      return (
        <iframe
          src={asset.file_url}
          title={asset.display_name || "PDF preview"}
          className="media-preview-document"
        />
      );
    }

    return (
      <div className="media-file-placeholder">
        <span>{asset.file_extension?.toUpperCase() || "FILE"}</span>
        <p>Preview is not available for this file type.</p>
      </div>
    );
  }

  return (
    <section className="media-workspace">
      <header className="media-workspace-header">
        <div>
          <span className="eyebrow">THE NIGHTJAR ARCHIVE</span>
          <h1>Media Library</h1>
          <p>Your archive of images, audio, video and documents.</p>
        </div>
        <span className="media-total">
          {assets.length} {assets.length === 1 ? "item" : "items"}
        </span>
      </header>

      {error && <div className="media-message media-error">{error}</div>}
      {notice && <div className="media-message media-notice">{notice}</div>}

      <form className="media-upload-form" onSubmit={uploadFile}>
        <div>
          <label htmlFor="media-upload">Add a file</label>
          <input
            ref={fileInput}
            id="media-upload"
            type="file"
            required
          />
          <small>Maximum upload size: 25 MB.</small>
        </div>
        <button type="submit" disabled={uploading}>
          {uploading ? "Uploading…" : "Upload file"}
        </button>
      </form>

      <div className="media-filters">
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search your media…"
          aria-label="Search media"
        />

        <select
          value={typeFilter}
          onChange={(event) => setTypeFilter(event.target.value)}
          aria-label="Filter by file type"
        >
          <option value="all">All file types</option>
          <option value="image">Images</option>
          <option value="audio">Audio</option>
          <option value="video">Video</option>
          <option value="document">Documents</option>
          <option value="other">Other</option>
        </select>

        <select
          value={visibilityFilter}
          onChange={(event) => setVisibilityFilter(event.target.value)}
          aria-label="Filter by visibility"
        >
          <option value="all">All visibility</option>
          <option value="private">Private</option>
          <option value="unlisted">Unlisted</option>
          <option value="public">Public</option>
        </select>
      </div>

      <div className="media-library-layout">
        <div className="media-library-list">
          {loading ? (
            <p>Loading your media…</p>
          ) : assets.length === 0 ? (
            <p>No media found. Upload your first file above.</p>
          ) : (
            assets.map((asset) => (
              <button
                type="button"
                key={asset.id}
                className={`media-library-item ${
                  selectedId === asset.id ? "selected" : ""
                }`}
                onClick={() => setSelectedId(asset.id)}
              >
                <span className="media-library-thumbnail">
                  {asset.asset_type === "image" ? (
                    <img
                      src={asset.file_url}
                      alt=""
                      loading="lazy"
                    />
                  ) : (
                    <span>
                      {asset.file_extension?.toUpperCase() || "FILE"}
                    </span>
                  )}
                </span>

                <span className="media-library-item-info">
                  <strong>
                    {asset.display_name || asset.original_filename}
                  </strong>
                  <small>
                    {formatBytes(asset.file_size_bytes)} ·{" "}
                    {asset.visibility}
                  </small>
                </span>
              </button>
            ))
          )}
        </div>

        <div className="media-detail-panel">
          {!selectedAsset ? (
            <div className="media-empty-detail">
              <h2>Select an item</h2>
              <p>Choose a file from your library to preview and edit it.</p>
            </div>
          ) : (
            <>
              <div className="media-preview">
                {renderPreview(selectedAsset)}
              </div>

              <div className="media-file-information">
                <strong>{selectedAsset.original_filename}</strong>
                <span>{formatBytes(selectedAsset.file_size_bytes)}</span>
                <span>Uploaded {formatDate(selectedAsset.uploaded_at)}</span>
              </div>

              <form className="media-edit-form" onSubmit={saveChanges}>
                <label>
                  Display name
                  <input
                    value={displayName}
                    onChange={(event) => setDisplayName(event.target.value)}
                  />
                </label>

                <label>
                  Alt text
                  <textarea
                    value={altText}
                    onChange={(event) => setAltText(event.target.value)}
                  />
                </label>

                <label>
                  Caption
                  <textarea
                    value={caption}
                    onChange={(event) => setCaption(event.target.value)}
                  />
                </label>

                <label>
                  Credit
                  <input
                    value={credit}
                    onChange={(event) => setCredit(event.target.value)}
                  />
                </label>

                <label>
                  Source
                  <input
                    value={source}
                    onChange={(event) => setSource(event.target.value)}
                  />
                </label>

                <label>
                  Visibility
                  <select
                    value={visibility}
                    onChange={(event) => setVisibility(event.target.value)}
                  >
                    <option value="private">Private</option>
                    <option value="unlisted">Unlisted</option>
                    <option value="public">Public</option>
                  </select>
                </label>

                <label className="media-checkbox">
                  <input
                    type="checkbox"
                    checked={spoiler}
                    onChange={(event) => setSpoiler(event.target.checked)}
                  />
                  Mark as spoiler
                </label>

                <label>
                  Content warnings
                  <textarea
                    value={warnings}
                    onChange={(event) => setWarnings(event.target.value)}
                    placeholder="One warning per line"
                  />
                </label>

                <button type="submit" disabled={saving}>
                  {saving ? "Saving…" : "Save changes"}
                </button>

                <button
                  type="button"
                  className="media-delete-button"
                  onClick={deleteAsset}
                >
                  Delete media
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
