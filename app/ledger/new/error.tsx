"use client";

export default function NewEntityError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto max-w-xl px-6 py-20">
      <h1 className="text-2xl font-semibold text-red-600">Create entity error</h1>
      <pre className="mt-4 overflow-auto rounded-lg bg-red-50 p-4 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">
        {error.message}
      </pre>
      {error.digest && (
        <p className="mt-2 text-xs text-muted-foreground">Digest: {error.digest}</p>
      )}
      <button
        onClick={reset}
        className="mt-6 rounded-md bg-foreground px-4 py-2 text-sm text-background hover:opacity-90"
      >
        Try again
      </button>
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- error boundary: full reload intentional */}
      <a
        href="/ledger/new"
        className="ml-4 mt-6 inline-block rounded-md border px-4 py-2 text-sm hover:bg-muted"
      >
        Back to form
      </a>
    </div>
  );
}
