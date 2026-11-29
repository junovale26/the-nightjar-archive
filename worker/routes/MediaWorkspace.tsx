
import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import "./media.css";

type AssetType = "image" | "audio" | "video" | "document" | "other";
type Visibility = "private" | "unlisted" | "public";

type MediaAsset = {
  id: string;
  original_filename: string;
  display_name: string | null;
  mime_type: string;
  file_extension: string | null;
  file_size_bytes: number;
  width: number | null;
  height: number | null;
  checksum: string | null;
  asset_type: AssetType;
  processing_status: string;
  alt_text: string | null;
  default_caption: string | null;
  credit: string | null;
  source: string | null;
  visibility: Visibility;
  is_spoiler: boolean;
  warnings: string[];
  uploaded_at: string;
  updated_at: string;
  file_url: string;
};

type MediaResponse = {
  status: string;
  assets: MediaAsset[];
  pagination: {
    total: number;
    limit: number;
    offset: number;
    has_more: boolean;
  };
  message?: string;
};

type EditorValues = {
  display_name: string;
  alt_text: string;
  default_caption: string;
  credit: string;
  source: string;
  visibility: Visibility;
  is_spoiler: boolean;
  warnings: string;
};

const PAGE_SIZE = 40;

async function readResponse<T>(response: Response): Promise<T> {
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      typeof data.message === "string"
        ? data.message
        : `Request failed (${response.status}).`,
    );
  }

  return data as T;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatDate(value: string): string {
  if (!value) return "Unknown date";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function emptyEditor(): EditorValues {
  return {
    display_name: "",
    alt_text: "",
    default_caption: "",
    credit: "",
    source: "",
    visibility: "private",
    is_spoiler: false,
    warnings: "",
  };
}

function assetEditor(asset: MediaAsset): EditorValues {
  return {
    display_name: asset.display_name || "",
    alt_text: asset.alt_text || "",
    default_caption: asset.default_caption || "",
    credit: asset.credit || "",
    source: asset.source || "",
    visibility: asset.visibility,
    is_spoiler: asset.is_spoiler,
    warnings: (asset.warnings || []).join("\n"),
  };
}

function assetTitle(asset: MediaAsset): string {
  return asset.display_name?.trim() || asset.original_filename;
}

function AssetPreview({
  asset,
  large = false,
}: {
  asset: MediaAsset;
  large?: boolean;
}) {
  if (asset.asset_type === "image") {
    return (
      <img
        className={large ? "media-preview-image large" : "media-preview-image"}
        src={asset.file_url}
        alt={asset.alt_text || asset.display_name || asset.original_filename}
      />
    );
  }

  if (asset.asset_type === "audio") {
    return (
      <div className="media-file-preview">
        <span className="media-file-icon">♫</span>
        <span>Audio file</span>
        {large && (
          <audio controls preload="metadata" src={asset.file_url}>
            Your browser does not support audio playback.
          </audio>
        )}
      </div>
    );
  }

  if (asset.asset_type === "video") {
    return large ? (
      <video className="media-preview-video" controls preload="metadata" src={asset.file_url}>
        Your browser does not support video playback.
      </video>
    ) : (
      <div className="media-file-preview">
        <span className="media-file-icon">▶</span>
        <span>Video</span>
      </div>
    );
  }

  if (asset.mime_type === "application/pdf" && large) {
    return (
      <iframe
        className="media-preview-document"
        src={asset.file_url}
        title={assetTitle(asset)}
      />
    );
  }

  return (
    <div className="media-file-preview">
      <span className="media-file-icon">
        {asset.asset_type === "document" ? "▤" : "◇"}
      </span>
      <span>{asset.asset_type}</span>
      <small>{asset.file_extension?.toUpperCase() || "FILE"}</small>
    </div>
  );
}

export default function MediaWorkspace() {
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [visibilityFilter, setVisibilityFilter] = useState("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editor, setEditor] = useState<EditorValues>(emptyEditor());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showUpload, setShowUpload] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadName, setUploadName] = useState("");
  const [uploadAlt, setUploadAlt] = useState("");
  const [uploadCaption, setUploadCaption] = useState("");
  const [uploadCredit, setUploadCredit] = useState("");
  const [uploadSource, setUploadSource] = useState("");
  const [uploadVisibility, setUploadVisibility] = useState<Visibility>("private");
  const [uploadSpoiler, setUploadSpoiler] = useState(false);
  const [uploadWarnings, setUploadWarnings] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const selectedAsset = useMemo(
    () => assets.find(asset => asset.id === selectedId) || null,
    [assets, selectedId],
  );

  async function loadAssets(nextOffset = 0, keepSelection = true) {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({
        limit: String(PAGE_SIZE),
        offset: String(nextOffset),
      });

      if (search.trim()) params.set("q", search.trim());
      if (typeFilter !== "all") params.set("type", typeFilter);
      if (visibilityFilter !== "all") {
        params.set("visibility", visibilityFilter);
      }

      const response = await fetch(`/admin/api/media?${params.toString()}`, {
        credentials: "same-origin",
      });

      const data = await readResponse<MediaResponse>(response);

      setAssets(data.assets || []);
      setTotal(data.pagination?.total || 0);
      setOffset(nextOffset);

      if (!keepSelection || !data.assets.some(asset => asset.id === selectedId)) {
        setSelectedId(data.assets[0]?.id || null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load media.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadAssets(0, false);
    }, 250);

    return () => window.clearTimeout(timer);
  }, [search, typeFilter, visibilityFilter]);

  useEffect(() => {
    if (selectedAsset) {
      setEditor(assetEditor(selectedAsset));
    } else {
      setEditor(emptyEditor());
    }
  }, [selectedId]);

  function updateEditor<K extends keyof EditorValues>(
    key: K,
    value: EditorValues[K],
  ) {
    setEditor(current => ({ ...current, [key]: value }));
  }

  function resetUpload() {
    setUploadFile(null);
    setUploadName("");
    setUploadAlt("");
    setUploadCaption("");
    setUploadCredit("");
    setUploadSource("");
    setUploadVisibility("private");
    setUploadSpoiler(false);
    setUploadWarnings("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function submitUpload(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!uploadFile) {
      setError("Choose a file before uploading.");
      return;
    }

    setUploading(true);
    setError("");
    setNotice("");

    const form = new FormData();
    form.append("file", uploadFile);
    form.append("display_name", uploadName);
    form.append("alt_text", uploadAlt);
    form.append("default_caption", uploadCaption);
    form.append("credit", uploadCredit);
    form.append("source", uploadSource);
    form.append("visibility", uploadVisibility);
    form.append("is_spoiler", String(uploadSpoiler));
    form.append(
      "warnings",
      JSON.stringify(
        uploadWarnings
          .split("\n")
          .map(item => item.trim())
          .filter(Boolean),
      ),
    );

    try {
      const response = await fetch("/admin/api/media", {
        method: "POST",
        credentials: "same-origin",
        body: form,
      });

      const data = await readResponse<{ status: string; asset: MediaAsset }>(
        response,
      );

      setNotice("Your file has been added to the Media Library.");
      setShowUpload(false);
      resetUpload();
      await loadAssets(0, false);
      setSelectedId(data.asset.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  async function saveAsset() {
    if (!selectedAsset) return;

    setSaving(true);
    setError("");
    setNotice("");

    const warnings = editor.warnings
      .split("\n")
      .map(item => item.trim())
      .filter(Boolean);

    try {
      const response = await fetch(
        `/admin/api/media/${encodeURIComponent(selectedAsset.id)}`,
        {
          method: "PATCH",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...editor,
            warnings,
          }),
        },
      );

      await readResponse(response);
      setNotice("Media details saved.");
      await loadAssets(offset, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save changes.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteAsset() {
    if (!selectedAsset) return;

    const confirmed = window.confirm(
      `Permanently delete "${assetTitle(selectedAsset)}"?\n\nThis removes the file from storage and cannot be undone.`,
    );

    if (!confirmed) return;

    setError("");
    setNotice("");

    try {
      const response = await fetch(
        `/admin/api/media/${encodeURIComponent(selectedAsset.id)}`,
        {
          method: "DELETE",
          credentials: "same-origin",
        },
      );

      await readResponse(response);
      setNotice("Media asset deleted.");
      setSelectedId(null);
      await loadAssets(offset, false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete asset.");
    }
  }

  const currentPage = Math.floor(offset / PAGE_SIZE) + 1;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <section className="media-workspace">
      <header className="media-heading">
        <div>
          <p className="media-eyebrow">ARCHIVE CONTENT</p>
          <h1>Media Library</h1>
          <p className="media-intro">
            A central collection of images, audio, video and documents used
            throughout the archive.
          </p>
        </div>

        <button
          type="button"
          className="media-primary-button"
          onClick={() => {
            setError("");
            setShowUpload(value => !value);
          }}
        >
          {showUpload ? "Close upload" : "+ Upload files"}
        </button>
      </header>

      {error && <div className="media-message error">{error}</div>}
      {notice && <div className="media-message success">{notice}</div>}

      {showUpload && (
        <form className="media-upload-panel" onSubmit={submitUpload}>
          <div className="media-panel-heading">
            <div>
              <p className="media-eyebrow">ADD TO ARCHIVE</p>
              <h2>Upload a file</h2>
            </div>
            <button
              type="button"
              className="media-text-button"
              onClick={() => {
                setShowUpload(false);
                resetUpload();
              }}
            >
              Cancel
            </button>
          </div>

          <label className="media-field media-file-field">
            <span>Choose file</span>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif,image/avif,audio/mpeg,audio/wav,audio/ogg,audio/mp4,video/mp4,video/webm,application/pdf,text/plain"
              onChange={event => setUploadFile(event.target.files?.[0] || null)}
              required
            />
            <small>
              Maximum 25 MB. Supported images, audio, video, PDF and plain text.
            </small>
            {uploadFile && (
              <small className="media-selected-file">
                {uploadFile.name} · {formatBytes(uploadFile.size)}
              </small>
            )}
          </label>

          <div className="media-form-grid">
            <label className="media-field">
              <span>Display name</span>
              <input
                value={uploadName}
                onChange={event => setUploadName(event.target.value)}
                placeholder="Optional title"
                maxLength={180}
              />
            </label>

            <label className="media-field">
              <span>Alt text</span>
              <input
                value={uploadAlt}
                onChange={event => setUploadAlt(event.target.value)}
                placeholder="Describe the image"
                maxLength={1000}
              />
            </label>

            <label className="media-field media-field-wide">
              <span>Caption</span>
              <textarea
                value={uploadCaption}
                onChange={event => setUploadCaption(event.target.value)}
                rows={2}
                maxLength={2000}
              />
            </label>

            <label className="media-field">
              <span>Credit</span>
              <input
                value={uploadCredit}
                onChange={event => setUploadCredit(event.target.value)}
                placeholder="Artist or creator"
                maxLength={500}
              />
            </label>

            <label className="media-field">
              <span>Source</span>
              <input
                value={uploadSource}
                onChange={event => setUploadSource(event.target.value)}
                placeholder="Source or reference"
                maxLength={1000}
              />
            </label>

            <label className="media-field">
              <span>Visibility</span>
              <select
                value={uploadVisibility}
                onChange={event =>
                  setUploadVisibility(event.target.value as Visibility)
                }
              >
                <option value="private">Private</option>
                <option value="unlisted">Unlisted</option>
                <option value="public">Public</option>
              </select>
            </label>

            <label className="media-field">
              <span>Content warnings</span>
              <textarea
                value={uploadWarnings}
                onChange={event => setUploadWarnings(event.target.value)}
                placeholder="One warning per line"
                rows={2}
              />
            </label>
          </div>

          <label className="media-check">
            <input
              type="checkbox"
              checked={uploadSpoiler}
              onChange={event => setUploadSpoiler(event.target.checked)}
            />
            <span>Mark as spoiler</span>
          </label>

          <div className="media-form-actions">
            <button
              type="submit"
              className="media-primary-button"
              disabled={uploading || !uploadFile}
            >
              {uploading ? "Uploading…" : "Upload to library"}
            </button>
          </div>
        </form>
      )}

      <div className="media-toolbar">
        <label className="media-search">
          <span className="media-visually-hidden">Search media</span>
          <span aria-hidden="true">⌕</span>
          <input
            value={search}
            onChange={event => setSearch(event.target.value)}
            placeholder="Search filenames, captions or alt text…"
          />
        </label>

        <label className="media-filter">
          <span className="media-visually-hidden">Filter by type</span>
          <select
            value={typeFilter}
            onChange={event => setTypeFilter(event.target.value)}
          >
            <option value="all">All file types</option>
            <option value="image">Images</option>
            <option value="audio">Audio</option>
            <option value="video">Video</option>
            <option value="document">Documents</option>
            <option value="other">Other</option>
          </select>
        </label>

        <label className="media-filter">
          <span className="media-visually-hidden">Filter by visibility</span>
          <select
            value={visibilityFilter}
            onChange={event => setVisibilityFilter(event.target.value)}
          >
            <option value="all">All visibility</option>
            <option value="private">Private</option>
            <option value="unlisted">Unlisted</option>
            <option value="public">Public</option>
          </select>
        </label>
      </div>

      <div className="media-results-line">
        <span>{total} {total === 1 ? "asset" : "assets"}</span>
        {total > 0 && (
          <span>Page {currentPage} of {pageCount}</span>
        )}
      </div>

      {loading ? (
        <div className="media-empty-state">Loading your media library…</div>
      ) : assets.length === 0 ? (
        <div className="media-empty-state">
          <span className="media-empty-icon">▧</span>
          <h2>Your library is empty</h2>
          <p>
            {search || typeFilter !== "all" || visibilityFilter !== "all"
              ? "No assets match these filters. Try changing your search."
              : "Upload your first image, audio file, video or document to get started."}
          </p>
          {!search && typeFilter === "all" && visibilityFilter === "all" && (
            <button
              type="button"
              className="media-primary-button"
              onClick={() => setShowUpload(true)}
            >
              Upload your first file
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="media-library-layout">
            <div className="media-asset-grid">
              {assets.map(asset => (
                <button
                  type="button"
                  key={asset.id}
                  className={`media-asset-card ${selectedId === asset.id ? "selected" : ""}`}
                  onClick={() => setSelectedId(asset.id)}
                >
                  <div className="media-asset-thumbnail">
                    <AssetPreview asset={asset} />
                    {asset.is_spoiler && (
                      <span className="media-spoiler-tag">SPOILER</span>
                    )}
                  </div>
                  <div className="media-asset-card-copy">
                    <strong>{assetTitle(asset)}</strong>
                    <span>{formatBytes(asset.file_size_bytes)}</span>
                    <span className="media-asset-meta">
                      {asset.asset_type} · {asset.visibility}
                    </span>
                  </div>
                </button>
              ))}
            </div>

            {selectedAsset && (
              <aside className="media-detail-panel">
                <div className="media-detail-preview">
                  <AssetPreview asset={selectedAsset} large />
                </div>

                <div className="media-detail-heading">
                  <div>
                    <p className="media-eyebrow">ASSET DETAILS</p>
                    <h2>{assetTitle(selectedAsset)}</h2>
                    <p className="media-original-name">
                      {selectedAsset.original_filename}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="media-close-detail"
                    onClick={() => setSelectedId(null)}
                    aria-label="Close asset details"
                  >
                    ×
                  </button>
                </div>

                <div className="media-technical-details">
                  <span>{selectedAsset.mime_type}</span>
                  <span>{formatBytes(selectedAsset.file_size_bytes)}</span>
                  <span>Uploaded {formatDate(selectedAsset.uploaded_at)}</span>
                </div>

                <div className="media-editor-fields">
                  <label className="media-field">
                    <span>Display name</span>
                    <input
                      value={editor.display_name}
                      onChange={event =>
                        updateEditor("display_name", event.target.value)
                      }
                      maxLength={180}
                    />
                  </label>

                  <label className="media-field">
                    <span>Alt text</span>
                    <textarea
                      value={editor.alt_text}
                      onChange={event =>
                        updateEditor("alt_text", event.target.value)
                      }
                      rows={2}
                      maxLength={1000}
                    />
                  </label>

                  <label className="media-field">
                    <span>Caption</span>
                    <textarea
                      value={editor.default_caption}
                      onChange={event =>
                        updateEditor("default_caption", event.target.value)
                      }
                      rows={3}
                      maxLength={2000}
                    />
                  </label>

                  <label className="media-field">
                    <span>Credit</span>
                    <input
                      value={editor.credit}
                      onChange={event =>
                        updateEditor("credit", event.target.value)
                      }
                      maxLength={500}
                    />
                  </label>

                  <label className="media-field">
                    <span>Source</span>
                    <input
                      value={editor.source}
                      onChange={event =>
                        updateEditor("source", event.target.value)
                      }
                      maxLength={1000}
                    />
                  </label>

                  <label className="media-field">
                    <span>Visibility</span>
                    <select
                      value={editor.visibility}
                      onChange={event =>
                        updateEditor(
                          "visibility",
                          event.target.value as Visibility,
                        )
                      }
                    >
                      <option value="private">Private</option>
                      <option value="unlisted">Unlisted</option>
                      <option value="public">Public</option>
                    </select>
                  </label>

                  <label className="media-field">
                    <span>Content warnings</span>
                    <textarea
                      value={editor.warnings}
                      onChange={event =>
                        updateEditor("warnings", event.target.value)
                      }
                      placeholder="One warning per line"
                      rows={3}
                    />
                  </label>

                  <label className="media-check">
                    <input
                      type="checkbox"
                      checked={editor.is_spoiler}
                      onChange={event =>
                        updateEditor("is_spoiler", event.target.checked)
                      }
                    />
                    <span>Mark as spoiler</span>
                  </label>
                </div>

                <div className="media-detail-actions">
                  <button
                    type="button"
                    className="media-primary-button"
                    onClick={saveAsset}
                    disabled={saving}
                  >
                    {saving ? "Saving…" : "Save changes"}
                  </button>

                  <a
                    className="media-open-file"
                    href={selectedAsset.file_url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open original file ↗
                  </a>

                  <button
                    type="button"
                    className="media-delete-button"
                    onClick={deleteAsset}
                  >
                    Delete asset
                  </button>
                </div>
              </aside>
            )}
          </div>

          <div className="media-pagination">
            <button
              type="button"
              className="media-secondary-button"
              disabled={offset === 0}
              onClick={() => void loadAssets(Math.max(0, offset - PAGE_SIZE))}
            >
              Previous
            </button>
            <span>{currentPage} / {pageCount}</span>
            <button
              type="button"
              className="media-secondary-button"
              disabled={offset + PAGE_SIZE >= total}
              onClick={() => void loadAssets(offset + PAGE_SIZE)}
            >
              Next
            </button>
          </div>
        </>
      )}
    </section>
  );
}
