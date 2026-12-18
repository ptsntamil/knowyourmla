"use client";

import React, { useState } from "react";

interface RevalidateResponse {
  revalidated?: boolean;
  paths?: string[];
  tags?: string[];
  all?: boolean;
  warning?: string;
  error?: string;
  timestamp?: string;
}

export default function RevalidateForm() {
  const [secret, setSecret] = useState("");
  const [pathsInput, setPathsInput] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const [revalidateAll, setRevalidateAll] = useState(false);
  const [loading, setLoading] = useState(false);
  const [statusCode, setStatusCode] = useState<number | null>(null);
  const [result, setResult] = useState<RevalidateResponse | null>(null);

  const parseList = (raw: string): string[] =>
    raw
      .split(/[\n,]+/)
      .map((item) => item.trim())
      .filter(Boolean);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setResult(null);
    setStatusCode(null);

    try {
      const response = await fetch("/api/revalidate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${secret}`,
        },
        body: JSON.stringify({
          paths: parseList(pathsInput),
          tags: parseList(tagsInput),
          all: revalidateAll,
        }),
      });
      setStatusCode(response.status);
      const data = (await response.json()) as RevalidateResponse;
      setResult(data);
    } catch (err) {
      setResult({
        error: err instanceof Error ? err.message : "Network request failed",
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5"
    >
      <div>
        <label
          htmlFor="revalidate-secret"
          className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5"
        >
          Revalidation Secret
        </label>
        <input
          id="revalidate-secret"
          type="password"
          required
          autoComplete="off"
          value={secret}
          onChange={(e) => setSecret(e.target.value)}
          placeholder="Enter REVALIDATE_SECRET"
          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
        />
      </div>

      <div>
        <label
          htmlFor="revalidate-paths"
          className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5"
        >
          Paths (comma or newline separated)
        </label>
        <textarea
          id="revalidate-paths"
          rows={3}
          value={pathsInput}
          onChange={(e) => setPathsInput(e.target.value)}
          placeholder="/tn/mla/palaniswami-k&#10;/tn/constituency/arani"
          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
        />
        <p className="mt-1 text-xs text-slate-500">
          Allowed prefixes: <code>/tn/</code>, <code>/parties</code>,{" "}
          <code>/sitemap</code> (max 25 combined items).
        </p>
      </div>

      <div>
        <label
          htmlFor="revalidate-tags"
          className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5"
        >
          Cache Tags (comma or newline separated)
        </label>
        <textarea
          id="revalidate-tags"
          rows={2}
          value={tagsInput}
          onChange={(e) => setTagsInput(e.target.value)}
          placeholder="mla:palaniswami-k, constituency:arani, election:2026"
          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
        />
      </div>

      <label className="flex items-start gap-3 p-3.5 rounded-xl bg-amber-50 border border-amber-200 cursor-pointer">
        <input
          type="checkbox"
          checked={revalidateAll}
          onChange={(e) => setRevalidateAll(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-amber-400"
        />
        <span className="text-xs text-amber-900 leading-relaxed">
          <strong className="block font-bold">Revalidate everything</strong>
          Invalidates global tags (<code>all-mla</code>,{" "}
          <code>all-constituencies</code>, <code>elections</code>,{" "}
          <code>parties</code>, <code>polling-results</code>). Use sparingly:
          every page will re-render on its next visit, causing a temporary CPU
          spike.
        </span>
      </label>

      <button
        type="submit"
        disabled={loading}
        className="w-full rounded-xl bg-slate-900 text-white font-bold text-sm py-3 px-4 hover:bg-slate-800 disabled:opacity-50 transition-colors"
      >
        {loading ? "Revalidating..." : "Trigger Revalidation"}
      </button>

      {result && (
        <div
          className={`rounded-xl p-4 text-xs font-mono whitespace-pre-wrap border ${
            statusCode && statusCode >= 200 && statusCode < 300
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : "bg-rose-50 border-rose-200 text-rose-900"
          }`}
        >
          {statusCode !== null && (
            <div className="font-bold mb-1">HTTP {statusCode}</div>
          )}
          {JSON.stringify(result, null, 2)}
        </div>
      )}
    </form>
  );
}
