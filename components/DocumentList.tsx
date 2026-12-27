"use client";

import { Check, FileUp, Pencil, Plus, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { api, errorMessage, stashImportWarnings, type DocumentSummary } from "@/lib/api";
import { timeAgo } from "@/lib/format";

export function DocumentList({ documents }: { documents: DocumentSummary[] }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [refreshing, startRefresh] = useTransition();
  const fileInput = useRef<HTMLInputElement>(null);

  async function run(action: () => Promise<void>) {
    setError("");
    setBusy(true);
    try {
      await action();
      startRefresh(() => router.refresh());
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const create = () =>
    run(async () => {
      const created = await api.createDocument();
      router.push(`/d/${created.id}?new=1`);
    });

  const importFile = (file: File) =>
    run(async () => {
      const { document, warnings } = await api.importDocument(file);
      stashImportWarnings(document.id, warnings);
      router.push(`/d/${document.id}`);
    });

  const rename = (target: DocumentSummary, title: string) =>
    run(async () => {
      if (title.trim() !== target.title) await api.renameDocument(target.id, title);
      setRenamingId(null);
    });

  const remove = (target: DocumentSummary) =>
    run(async () => {
      if (!confirm(`Delete “${target.title}” for everyone? This cannot be undone.`)) return;
      await api.deleteDocument(target.id);
    });

  const owned = documents.filter((d) => d.role === "owner");
  const shared = documents.filter((d) => d.role !== "owner");
  const rowProps = { busy: busy || refreshing, renamingId, onRenameStart: setRenamingId, onRename: rename };

  return (
    <>
      <div className="home-heading">
        <h1>Documents</h1>
        <div className="home-actions">
          <button className="button" disabled={busy} onClick={() => fileInput.current?.click()}>
            <FileUp size={17} /> Import file
          </button>
          <button className="button primary" disabled={busy} onClick={create}>
            <Plus size={17} /> New document
          </button>
        </div>
        <p className="muted import-hint">Import turns a .txt, .md or .docx file (up to 2 MB) into a new document.</p>
        <input
          ref={fileInput}
          type="file"
          accept=".txt,.md,.docx"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = ""; // So choosing the same file again still fires.
            if (file) void importFile(file);
          }}
        />
      </div>
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      <section aria-labelledby="owned-heading">
        <h2 id="owned-heading">Owned by you</h2>
        {owned.length === 0 ? (
          <p className="empty">You have no documents yet. Create one, or import a file.</p>
        ) : (
          <ul className="document-list">
            {owned.map((d) => (
              <Row key={d.id} document={d} {...rowProps} onDelete={remove} />
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="shared-heading">
        <h2 id="shared-heading">Shared with you</h2>
        {shared.length === 0 ? (
          <p className="empty">Documents other people share with you will appear here.</p>
        ) : (
          <ul className="document-list">
            {shared.map((d) => (
              <Row key={d.id} document={d} {...rowProps} />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

type RowProps = {
  document: DocumentSummary;
  busy: boolean;
  renamingId: string | null;
  onRenameStart: (id: string | null) => void;
  onRename: (document: DocumentSummary, title: string) => void;
  onDelete?: (document: DocumentSummary) => void;
};

function Row({ document: d, busy, renamingId, onRenameStart, onRename, onDelete }: RowProps) {
  const canRename = d.role !== "viewer";

  if (renamingId === d.id) {
    return (
      <li>
        <form
          className="rename-form"
          onSubmit={(event) => {
            event.preventDefault();
            onRename(d, String(new FormData(event.currentTarget).get("title") ?? ""));
          }}
        >
          <input
            name="title"
            aria-label="Document title"
            defaultValue={d.title}
            maxLength={200}
            required
            autoFocus
            onFocus={(event) => event.currentTarget.select()}
            onKeyDown={(event) => event.key === "Escape" && onRenameStart(null)}
          />
          <button className="icon-button" disabled={busy} title="Save title" aria-label="Save title">
            <Check size={17} />
          </button>
          <button type="button" className="icon-button" onClick={() => onRenameStart(null)} title="Cancel" aria-label="Cancel">
            <X size={17} />
          </button>
        </form>
      </li>
    );
  }

  return (
    <li>
      <a href={`/d/${d.id}`}>
        <span className="document-title">{d.title}</span>
        {d.role !== "owner" && (
          <span className="document-owner">
            From {d.owner.name}{" "}
            <span className={`badge ${d.role}`}>{d.role === "editor" ? "Can edit" : "View only"}</span>
          </span>
        )}
        <span className="document-time">Edited {timeAgo(d.updatedAt)}</span>
      </a>
      {canRename && (
        <button
          className="icon-button"
          disabled={busy}
          onClick={() => onRenameStart(d.id)}
          title="Rename"
          aria-label={`Rename ${d.title}`}
        >
          <Pencil size={16} />
        </button>
      )}
      {onDelete && (
        <button
          className="icon-button"
          disabled={busy}
          onClick={() => onDelete(d)}
          title="Delete"
          aria-label={`Delete ${d.title}`}
        >
          <Trash2 size={17} />
        </button>
      )}
    </li>
  );
}
