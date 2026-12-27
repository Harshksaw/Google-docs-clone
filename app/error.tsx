"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <p className="page-message" role="alert">
      Something went wrong loading this page. <button className="button" onClick={reset}>Try again</button>
    </p>
  );
}
