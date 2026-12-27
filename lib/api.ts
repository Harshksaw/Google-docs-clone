// Types shared by the server and the browser, and the browser's fetch wrapper.
export type ShareRole = "viewer" | "editor";
export type Role = "owner" | ShareRole;

export interface DocumentSummary {
  id: string;
  title: string;
  role: Role;
  owner: { id: string; name: string };
  updatedAt: string;
  /** Name of the last person to change it, if we may see their profile. */
  updatedBy: string | null;
}

export interface FullDocument extends DocumentSummary {
  content: string;
  version: number;
}

export interface Share {
  id: string;
  name: string;
  email: string;
  role: ShareRole;
}

export class ApiError extends Error {
  constructor(
    /** 0 when the server could not be reached. */
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const isForm = body instanceof FormData;
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: body === undefined || isForm ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "offline", "Could not reach the server. Check your connection and try again.");
  }
  if (response.status === 204) return undefined as T;

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(
      response.status,
      data?.error?.code ?? "unknown",
      data?.error?.message ?? "Something went wrong. Please try again.",
    );
  }
  return data as T;
}

export const api = {
  getDocument: (id: string) => request<FullDocument>("GET", `/documents/${id}`),
  createDocument: (init: { title?: string; content?: string } = {}) =>
    request<DocumentSummary>("POST", "/documents", init),
  saveContent: (id: string, content: string, baseVersion: number) =>
    request<{ version: number }>("PUT", `/documents/${id}/content`, { content, baseVersion }),
  importDocument: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<{ document: DocumentSummary; warnings: string[] }>("POST", "/documents/import", form);
  },
  renameDocument: (id: string, title: string) => request<DocumentSummary>("PATCH", `/documents/${id}`, { title }),
  deleteDocument: (id: string) => request<void>("DELETE", `/documents/${id}`),

  listShares: (id: string) => request<Share[]>("GET", `/documents/${id}/shares`),
  share: (id: string, email: string, role: ShareRole) =>
    request<Share[]>("PUT", `/documents/${id}/shares`, { email, role }),
  unshare: (id: string, userId: string) => request<void>("DELETE", `/documents/${id}/shares/${userId}`),
};

export function errorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : "Something went wrong. Please try again.";
}

/** Import warnings travel to the editor once, so they do not come back after a refresh. */
const warningsKey = (id: string) => `folio:import-warnings:${id}`;
export function stashImportWarnings(id: string, warnings: string[]) {
  if (warnings.length > 0) sessionStorage.setItem(warningsKey(id), JSON.stringify(warnings));
}
export function takeImportWarnings(id: string): string[] {
  const raw = sessionStorage.getItem(warningsKey(id));
  sessionStorage.removeItem(warningsKey(id));
  return raw ? (JSON.parse(raw) as string[]) : [];
}
