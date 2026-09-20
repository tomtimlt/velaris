import { type FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { keepPreviousData } from "@tanstack/react-query";
import { Check, Copy, Plus } from "lucide-react";
import { trpc } from "@/providers/trpc";
import BrandMark, { BRAND_NAME } from "@/components/BrandMark";
import { cn } from "@/lib/utils";
import { clearAdminKey, readAdminKey, writeAdminKey } from "@/lib/admin";

function formatWhen(iso: string | null): string {
  if (!iso) return "—";
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return "—";
  return new Date(at).toLocaleString();
}

export default function AdminPage() {
  const [key, setKey] = useState(() => readAdminKey() ?? "");
  const [unlocked, setUnlocked] = useState(false);
  const [durable, setDurable] = useState(true);
  const lastGoodRows = useRef<
    {
      id: string;
      createdAt: string;
      lastLoginAt: string | null;
      lastSeenAt: string | null;
      connected: boolean;
    }[]
  >([]);
  const [gateError, setGateError] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const [lastMinted, setLastMinted] = useState<string | null>(null);

  const unlock = trpc.admin.unlock.useMutation({
    onSuccess: data => {
      writeAdminKey(key);
      setUnlocked(true);
      setDurable(data.durable);
      setGateError("");
    },
    onError: err => {
      clearAdminKey();
      setUnlocked(false);
      setGateError(err.message || "Invalid admin key.");
    },
  });

  const utils = trpc.useUtils();
  const users = trpc.admin.users.useQuery(undefined, {
    enabled: unlocked,
    refetchInterval: unlocked ? 8_000 : false,
    placeholderData: keepPreviousData,
  });

  useEffect(() => {
    const stored = readAdminKey();
    if (stored) unlock.mutate({ key: stored });
    // Try stored key once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const createUser = trpc.admin.createUser.useMutation({
    onSuccess: created => {
      setLastMinted(created.id);
      utils.admin.users.setData(undefined, prev => {
        const rows = prev ?? [];
        if (rows.some(row => row.id === created.id)) return rows;
        return [
          {
            id: created.id,
            createdAt: created.createdAt,
            lastLoginAt: null,
            lastSeenAt: null,
            connected: false,
          },
          ...rows,
        ];
      });
      void utils.admin.users.invalidate();
      copyUuid(created.id);
    },
  });

  const copyUuid = (id: string) => {
    void navigator.clipboard.writeText(id).then(
      () => {
        setCopied(id);
        window.setTimeout(
          () => setCopied(cur => (cur === id ? null : cur)),
          1600
        );
      },
      () => {
        /* Clipboard can be denied in some browsers; the UUID stays visible. */
      }
    );
  };

  const submitGate = (e: FormEvent) => {
    e.preventDefault();
    if (!key.trim()) {
      setGateError("Enter your admin key.");
      return;
    }
    writeAdminKey(key);
    unlock.mutate({ key: key.trim() });
  };

  const fetched = users.data ?? [];
  if (fetched.length > 0) lastGoodRows.current = fetched;
  const dropped = fetched.length === 0 && lastGoodRows.current.length > 0;
  const rows = dropped ? lastGoodRows.current : fetched;
  const connected = useMemo(() => rows.filter(u => u.connected).length, [rows]);

  if (!unlocked) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-bg-app px-4">
        <form
          onSubmit={submitGate}
          className="ui-card w-full max-w-[400px] p-5"
        >
          <div className="mb-4 flex items-center gap-2.5">
            <BrandMark className="h-8 w-8 shrink-0 object-contain" />
            <div>
              <p className="text-[13px] font-bold uppercase tracking-[0.14em] text-text-primary">
                {BRAND_NAME}
              </p>
              <p className="text-mono-sm text-text-secondary">
                Admin · UUID invites
              </p>
            </div>
          </div>
          <label className="flex flex-col gap-1.5">
            <span className="text-section-label uppercase text-text-secondary">
              Admin key
            </span>
            <input
              type="password"
              autoComplete="current-password"
              value={key}
              onChange={e => {
                setKey(e.target.value);
                if (gateError) setGateError("");
              }}
              className="h-10 rounded-md border border-border bg-bg-input px-3 text-body text-text-primary outline-none focus:border-border-strong"
            />
          </label>
          {gateError ? (
            <p className="mt-2 text-mono-sm text-down">{gateError}</p>
          ) : null}
          <button
            type="submit"
            disabled={unlock.isPending}
            className="mt-4 h-10 w-full rounded-md bg-accent-solid text-[12px] font-semibold uppercase tracking-[0.14em] text-white hover:bg-accent-solid-hover disabled:opacity-50"
          >
            {unlock.isPending ? "Checking" : "Open dashboard"}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="h-[100dvh] overflow-y-auto bg-bg-app px-6 py-6 text-text-primary">
      <header className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <BrandMark className="h-8 w-8 shrink-0 object-contain" />
          <div>
            <h1 className="text-[13px] font-bold uppercase tracking-[0.14em]">
              {BRAND_NAME}
            </h1>
            <p className="text-mono-sm text-text-secondary">
              Admin · {rows.length} user{rows.length === 1 ? "" : "s"} ·{" "}
              {connected} connected
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => createUser.mutate()}
            disabled={createUser.isPending}
            className="flex h-9 items-center gap-1.5 rounded-md bg-accent-solid px-3 text-[12px] font-semibold uppercase tracking-[0.1em] text-white hover:bg-accent-solid-hover disabled:opacity-50"
          >
            <Plus size={14} strokeWidth={2} />
            {createUser.isPending ? "Generating" : "Generate UUID"}
          </button>
          <button
            type="button"
            onClick={() => {
              clearAdminKey();
              setUnlocked(false);
            }}
            className="h-9 rounded-md bg-bg-input px-3 text-[12px] text-text-secondary hover:text-text-primary"
          >
            Lock
          </button>
        </div>
      </header>

      {createUser.error ? (
        <p className="mx-auto mt-4 max-w-5xl text-mono-sm text-down">
          {createUser.error.message}
        </p>
      ) : null}
      {users.error ? (
        <p className="mx-auto mt-4 max-w-5xl text-mono-sm text-down">
          {users.error.message}
        </p>
      ) : null}
      {!durable ? (
        <p className="mx-auto mt-4 max-w-5xl rounded-md border border-warn/40 bg-warn/10 px-4 py-3 text-mono-sm text-warn">
          UUID invites are stored on this serverless instance only. Another
          request can show an empty table. Add{" "}
          <code className="font-mono">BLOB_READ_WRITE_TOKEN</code> from a Vercel
          Blob store so accounts survive.
        </p>
      ) : null}
      {dropped ? (
        <p className="mx-auto mt-4 max-w-5xl rounded-md border border-warn/40 bg-warn/10 px-4 py-3 text-mono-sm text-warn">
          A later read returned no users. Showing the last good list — do not
          generate replacements until Blob is connected.
        </p>
      ) : null}

      {lastMinted ? (
        <div className="ui-card mx-auto mt-5 flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <div>
            <p className="text-section-label uppercase text-text-secondary">
              Give this UUID to the tester
            </p>
            <code className="font-mono text-[13px] text-text-primary">
              {lastMinted}
            </code>
          </div>
          <button
            type="button"
            onClick={() => copyUuid(lastMinted)}
            className="h-9 rounded-md bg-bg-input px-3 text-[12px] text-text-secondary hover:text-text-primary"
          >
            {copied === lastMinted ? "Copied" : "Copy"}
          </button>
        </div>
      ) : null}

      <div className="ui-card mx-auto mt-5 max-w-5xl overflow-x-auto">
        <table className="w-full text-left text-[13px]">
          <thead>
            <tr className="border-b border-border text-section-label uppercase text-text-secondary">
              <th className="px-4 py-2.5 font-semibold">UUID</th>
              <th className="px-4 py-2.5 font-semibold">Created</th>
              <th className="px-4 py-2.5 font-semibold">Last login</th>
              <th className="px-4 py-2.5 font-semibold">Connection</th>
            </tr>
          </thead>
          <tbody>
            {users.isLoading && rows.length === 0 ? (
              <tr>
                <td
                  colSpan={4}
                  className="px-4 py-8 text-center text-text-secondary"
                >
                  Loading UUIDs…
                </td>
              </tr>
            ) : users.error && rows.length === 0 ? (
              <tr>
                <td
                  colSpan={4}
                  className="px-4 py-8 text-center text-text-secondary"
                >
                  Could not load UUIDs. Retry in a moment.
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td
                  colSpan={4}
                  className="px-4 py-8 text-center text-text-secondary"
                >
                  No users yet. Generate a UUID and send it to a tester.
                </td>
              </tr>
            ) : (
              rows.map(user => (
                <tr
                  key={user.id}
                  className="border-b border-border/60 last:border-b-0"
                >
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-2">
                      <code className="font-mono text-[12px] text-text-primary">
                        {user.id}
                      </code>
                      <button
                        type="button"
                        aria-label="Copy UUID"
                        onClick={() => copyUuid(user.id)}
                        className="grid h-7 w-7 place-items-center rounded-md text-text-muted hover:bg-bg-input hover:text-text-primary"
                      >
                        {copied === user.id ? (
                          <Check size={14} />
                        ) : (
                          <Copy size={14} />
                        )}
                      </button>
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-text-secondary">
                    {formatWhen(user.createdAt)}
                  </td>
                  <td className="px-4 py-2.5 text-text-secondary">
                    {formatWhen(user.lastLoginAt)}
                  </td>
                  <td className="px-4 py-2.5">
                    <span
                      className={cn(
                        "inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.08em]",
                        user.connected
                          ? "bg-up/15 text-up"
                          : "bg-bg-input text-text-muted"
                      )}
                    >
                      {user.connected
                        ? "OK"
                        : user.lastSeenAt
                          ? "Offline"
                          : "Never"}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
