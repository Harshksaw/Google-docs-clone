"use client";

import { X } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { api, errorMessage, type Share, type ShareRole } from "@/lib/api";
import { Avatar } from "./Avatar";

type Props = {
  documentId: string;
  owner: { id: string; name: string; email: string };
  onClose: () => void;
};

// No list of suggested people: with real accounts it would reveal everyone's email.
export function ShareDialog({ documentId, owner, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const emailInput = useRef<HTMLInputElement>(null);
  const [shares, setShares] = useState<Share[] | null>(null);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<ShareRole>("editor");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    emailInput.current?.focus(); // showModal would otherwise focus the Close button.
    api.listShares(documentId).then(setShares, (e) => setError(errorMessage(e)));
    return () => element?.close();
  }, [documentId]);

  async function run(action: () => Promise<void>) {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      await action();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const grant = (toEmail: string, toRole: ShareRole, message: string) =>
    run(async () => {
      setShares(await api.share(documentId, toEmail, toRole));
      setNotice(message);
    });

  const revoke = (person: Share) =>
    run(async () => {
      await api.unshare(documentId, person.id);
      setShares((current) => current?.filter((share) => share.id !== person.id) ?? null);
      setNotice(`${person.name} no longer has access.`);
    });

  function submit(event: FormEvent) {
    event.preventDefault();
    const target = email.trim();
    void grant(target, role, `Shared with ${target}.`).then(() => setEmail(""));
  }

  return (
    <dialog ref={dialog} className="share-dialog" aria-labelledby="share-heading" onCancel={onClose}>
      <header>
        <h2 id="share-heading">Share this document</h2>
        <button className="icon-button" onClick={onClose} aria-label="Close">
          <X size={18} />
        </button>
      </header>
      <form onSubmit={submit}>
        <input
          type="email"
          ref={emailInput}
          required
          placeholder="Email of someone with a Folio account"
          aria-label="Email address"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <RoleSelect label="Access" value={role} onChange={setRole} />
        <button className="button primary" disabled={busy}>
          Share
        </button>
      </form>
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}
      <ul className="people">
        <li>
          <Avatar user={owner} />
          <span>
            <strong>{owner.name}</strong>
            <small>{owner.email}</small>
          </span>
          <span className="muted">Owner</span>
        </li>
        {shares === null && !error && <li className="muted">Loading…</li>}
        {shares?.map((share) => (
          <li key={share.id}>
            <Avatar user={share} />
            <span>
              <strong>{share.name}</strong>
              <small>{share.email}</small>
            </span>
            <RoleSelect
              label={`Access for ${share.name}`}
              value={share.role}
              disabled={busy}
              onChange={(next) =>
                void grant(share.email, next, `${share.name} can now ${next === "editor" ? "edit" : "only view"}.`)
              }
            />
            <button
              className="icon-button"
              disabled={busy}
              onClick={() => void revoke(share)}
              title="Remove access"
              aria-label={`Remove ${share.name}`}
            >
              <X size={17} />
            </button>
          </li>
        ))}
      </ul>
    </dialog>
  );
}

function RoleSelect(props: { label: string; value: ShareRole; disabled?: boolean; onChange: (role: ShareRole) => void }) {
  return (
    <select
      aria-label={props.label}
      value={props.value}
      disabled={props.disabled}
      onChange={(event) => props.onChange(event.target.value as ShareRole)}
    >
      <option value="editor">Can edit</option>
      <option value="viewer">Can view</option>
    </select>
  );
}
