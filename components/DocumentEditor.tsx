"use client";

import { ArrowLeft, Check, CloudAlert, LoaderCircle, Users } from "lucide-react";
import { Placeholder } from "@tiptap/extension-placeholder";
import { EditorContent, useEditor } from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, errorMessage, takeImportWarnings, type FullDocument } from "@/lib/api";
import { Autosaver, type SaveState } from "@/lib/autosaver";
import { ShareDialog } from "./ShareDialog";
import { Toolbar } from "./Toolbar";
import { UserMenu } from "./UserMenu";

const extensions = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
    link: { openOnClick: "whenNotEditable" },
    trailingNode: false, // It would edit the document just by opening it.
  }),
  Placeholder.configure({ placeholder: "Start writing…" }),
];

type Props = { user: { id: string; name: string; email: string }; initial: FullDocument };

export function DocumentEditor({ user, initial }: Props) {
  const { id } = initial;
  const canEdit = initial.role !== "viewer";
  const router = useRouter();
  const pathname = usePathname();
  // "?new=1" means we just created it: select the title once, then drop the flag so a refresh does not repeat it.
  const searchParams = useSearchParams();
  const [isNew] = useState(() => searchParams.get("new") === "1");
  const [title, setTitle] = useState(initial.title);
  const [saveState, setSaveState] = useState<SaveState>({ kind: "saved" });
  const [error, setError] = useState("");
  const [sharing, setSharing] = useState(false);
  const [warnings, setWarnings] = useState<string[]>([]);
  const renaming = useRef<Promise<void>>(undefined);

  const [saver] = useState(
    () =>
      new Autosaver({
        version: initial.version,
        save: (content, baseVersion) => api.saveContent(id, content, baseVersion),
        onChange: setSaveState,
      }),
  );

  const editor = useEditor({
    extensions,
    content: initial.content,
    editable: canEdit,
    immediatelyRender: false, // Avoids a hydration mismatch: TipTap renders in the browser only.
    editorProps: { attributes: { "aria-label": "Document content", class: "prose" } },
    onUpdate: ({ editor: e }) => saver.change(e.getHTML()),
  });

  // Read once and cleared, so a refresh does not repeat it. Only set when found: React's
  // development mode runs effects twice, and the second run must not wipe the first.
  useEffect(() => {
    const found = takeImportWarnings(id);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sessionStorage exists only in the browser.
    if (found.length > 0) setWarnings(found);
  }, [id]);

  useEffect(() => {
    if (isNew) router.replace(pathname, { scroll: false });
  }, [isNew, pathname, router]);

  useEffect(() => {
    document.title = `${title} · Folio`;
  }, [title]);

  // Save on the way out, and warn if the tab closes before that finishes.
  useEffect(() => {
    const warnIfDirty = (event: BeforeUnloadEvent) => {
      if (!saver.dirty) return;
      void saver.flush();
      event.preventDefault();
    };
    addEventListener("beforeunload", warnIfDirty);
    return () => {
      removeEventListener("beforeunload", warnIfDirty);
      void saver.flush();
    };
  }, [saver]);

  function show(latest: FullDocument) {
    if (latest.role !== initial.role) {
      router.refresh(); // The server page re-renders with a fresh editor for the new role.
      return;
    }
    // emitUpdate: false, so loading someone else's changes does not trigger a save.
    editor?.commands.setContent(latest.content, { emitUpdate: false });
    saver.reset(latest.version);
    setTitle(latest.title);
  }

  // Coming back to the tab picks up other people's changes, unless we have our own unsaved ones.
  useEffect(() => {
    const refresh = async () => {
      if (saver.dirty) return;
      const latest = await api.getDocument(id).catch(() => null); // Saving reports lost access.
      if (!latest || saver.dirty) return;
      if (latest.version > saver.currentVersion || latest.role !== initial.role || latest.title !== title) show(latest);
    };
    addEventListener("focus", refresh);
    return () => removeEventListener("focus", refresh);
  });

  async function run(action: () => Promise<void>) {
    setError("");
    try {
      await action();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  function rename(value: string) {
    const next = value.trim() || "Untitled document";
    const previous = title;
    setTitle(next);
    if (next === previous) return;
    renaming.current = api.renameDocument(id, next).then(
      () => setError(""),
      (e) => {
        setTitle(previous);
        setError(errorMessage(e));
      },
    );
  }

  /** Finishes saving before moving on, so nothing is lost silently. Returns false to stay. */
  async function finishSaving(): Promise<boolean> {
    await renaming.current;
    await saver.flush();
    return !saver.dirty || confirm("Your latest changes have not been saved. Leave anyway?");
  }

  const loadLatest = () => run(async () => show(await api.getDocument(id)));

  const saveAsCopy = () =>
    run(async () => {
      const copy = await api.createDocument({
        title: `${title} (my copy)`.slice(0, 200),
        content: editor?.getHTML() ?? "",
      });
      saver.reset(saver.currentVersion);
      router.push(`/d/${copy.id}`);
    });

  return (
    <>
      <header className="top-bar document-bar">
        <button
          className="icon-button"
          onClick={async () => {
            if (await finishSaving()) router.push("/");
          }}
          aria-label="Back to documents"
          title="Back to documents"
        >
          <ArrowLeft size={19} />
        </button>
        <TitleField title={title} editable={canEdit} selectOnMount={isNew} onRename={rename} />
        {canEdit ? <SaveStatus state={saveState} /> : <span className="badge viewer">View only</span>}
        <span className="spacer" />
        {initial.role === "owner" ? (
          <button className="button" onClick={() => setSharing(true)}>
            <Users size={17} /> <span>Share</span>
          </button>
        ) : (
          <span className="muted owner-note">Owned by {initial.owner.name}</span>
        )}
        <UserMenu user={user} beforeSignOut={finishSaving} />
      </header>

      {canEdit && editor && <Toolbar editor={editor} />}

      <main className="desk">
        {saveState.kind === "blocked" && (
          <div className="notice warning" role="alert">
            <p>
              {saveState.message}{" "}
              {saveState.reason === "conflict"
                ? "To avoid overwriting it, your latest changes have not been saved."
                : "Your latest changes have not been saved."}
            </p>
            <button className="button" onClick={saveAsCopy}>
              Save mine as a copy
            </button>
            {saveState.reason === "conflict" && (
              <button className="button" onClick={loadLatest}>
                Discard mine and load the latest
              </button>
            )}
          </div>
        )}
        {error && (
          <p className="notice error" role="alert">
            {error}
          </p>
        )}
        {warnings.length > 0 && (
          <div className="notice" role="status">
            <p>Imported. {warnings.join(" ")}</p>
            <button className="button" onClick={() => setWarnings([])}>
              Got it
            </button>
          </div>
        )}
        <EditorContent editor={editor} className="sheet" />
      </main>

      {sharing && <ShareDialog documentId={id} owner={user} onClose={() => setSharing(false)} />}
    </>
  );
}

function TitleField(props: { title: string; editable: boolean; selectOnMount: boolean; onRename: (title: string) => void }) {
  const [draft, setDraft] = useState(props.title);
  const [shown, setShown] = useState(props.title);
  const input = useRef<HTMLInputElement>(null);

  // Follow renames that come from elsewhere (a failed rename, another person's change).
  if (shown !== props.title) {
    setShown(props.title);
    setDraft(props.title);
  }

  useEffect(() => {
    if (props.selectOnMount) input.current?.select();
  }, [props.selectOnMount]);

  if (!props.editable) return <h1 className="title-field">{props.title}</h1>;
  return (
    <input
      ref={input}
      className="title-field"
      aria-label="Document title"
      maxLength={200}
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => props.onRename(draft)}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
      }}
    />
  );
}

function SaveStatus({ state }: { state: SaveState }) {
  return (
    <span className={`save-status ${state.kind}`} role="status">
      {state.kind === "saved" && (
        <>
          <Check size={15} /> Saved
        </>
      )}
      {state.kind === "saving" && (
        <>
          <LoaderCircle size={15} /> Saving…
        </>
      )}
      {state.kind === "retrying" && (
        <span title={state.message}>
          <CloudAlert size={15} /> Not saved, retrying
        </span>
      )}
      {state.kind === "blocked" && (
        <>
          <CloudAlert size={15} /> Not saved
        </>
      )}
    </span>
  );
}
