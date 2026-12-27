import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";

/** An error whose message is safe and useful to show to the person using the app. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export const notFound = () =>
  new HttpError(404, "not_found", "This document does not exist, or you do not have access to it.");
export const unauthorized = () => new HttpError(401, "unauthorized", "Your session has ended. Sign in again.");

/** Postgres and PostgREST errors from Supabase, as an HttpError or null if unexpected. */
export function fromDatabaseError(error: { code?: string; message?: string }): HttpError | null {
  switch (error.code) {
    case "42501": // insufficient_privilege: a column or table the role may not touch
      return new HttpError(403, "forbidden", "You do not have permission to do that.");
    case "23514": // check_violation
      return new HttpError(400, "invalid", "That value is too long or empty.");
    case "22P02": // invalid_text_representation, e.g. a malformed uuid
      return notFound();
    default:
      return null;
  }
}

/** Runs a route handler and turns any error into one JSON shape: { error: { code, message } }. */
export async function respond(handler: () => Promise<Response>): Promise<Response> {
  try {
    return await handler();
  } catch (error) {
    if (error instanceof HttpError) {
      return NextResponse.json({ error: { code: error.code, message: error.message } }, { status: error.status });
    }
    if (error instanceof z.ZodError) {
      const message = error.issues[0]?.message ?? "That request is not valid.";
      return NextResponse.json({ error: { code: "invalid", message } }, { status: 400 });
    }
    console.error(error);
    return NextResponse.json(
      { error: { code: "server_error", message: "Something went wrong on our side. Please try again." } },
      { status: 500 },
    );
  }
}

/** Parses a JSON request body, with a clear error when it is not JSON. */
export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new HttpError(400, "invalid", "The request body must be JSON.");
  }
}
