import { type FormEvent, useState } from "react";
import { trpc } from "@/providers/trpc";
import BrandMark from "@/components/BrandMark";
import { writeBetaSession } from "@/lib/beta";
import AuthHero from "@/pages/auth/AuthHero";
import { positivus as c } from "@/pages/auth/palette";

export default function BetaLogin({ onEnter }: { onEnter: () => void }) {
  const [uuid, setUuid] = useState("");
  const [error, setError] = useState("");
  const login = trpc.auth.login.useMutation({
    onSuccess: data => {
      writeBetaSession(data.id);
      onEnter();
    },
    onError: err => {
      setError(err.message || "Unknown access key.");
    },
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const value = uuid.trim();
    if (!value) {
      setError("Enter the access key you were given.");
      return;
    }
    setError("");
    login.mutate({ uuid: value });
  };

  const muted = "rgba(255,255,255,0.6)";

  return (
    <div
      className="flex min-h-[100dvh] items-stretch"
      style={{ background: c.black }}
    >
      <AuthHero />

      <section
        className="relative flex w-full shrink-0 flex-col items-center justify-center px-6 py-10 sm:px-10 lg:w-[575px]"
        style={{ background: c.dark, color: c.white }}
      >
        <form
          onSubmit={submit}
          className="flex w-full max-w-[495px] flex-col gap-[22px]"
        >
          <div className="flex flex-col gap-4">
            <BrandMark
              variant="lockup"
              alt="Velaris"
              className="h-28 w-auto max-w-full object-contain object-left lg:hidden"
            />
            <BrandMark
              variant="wordmark"
              alt=""
              className="h-10 w-auto max-w-full object-contain lg:hidden"
            />
            <div className="flex items-center gap-2.5">
              <BrandMark className="h-9 w-9 shrink-0 object-contain" />
              <span className="text-[13px] font-bold uppercase tracking-[0.16em]">
                Velaris
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <p
              className="text-[12px] font-semibold uppercase tracking-[0.18em]"
              style={{ color: c.lime }}
            >
              Beta testing
            </p>
            <h2 className="font-sans text-[32px] font-extrabold leading-9 tracking-[-0.03em] text-white">
              Enter your access key
            </h2>
            <p className="text-[14px] leading-[18px]" style={{ color: muted }}>
              Invite only. Paste the UUID you received to open the terminal.
            </p>
          </div>

          <label className="flex flex-col gap-1.5">
            <span
              className="text-[14px] font-medium leading-[18px]"
              style={{ color: muted }}
            >
              Access key
            </span>
            <input
              type="text"
              autoComplete="off"
              spellCheck={false}
              autoFocus
              value={uuid}
              onChange={e => {
                setUuid(e.target.value);
                if (error) setError("");
              }}
              placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
              className="h-10 w-full rounded-md border-[0.5px] px-3 font-mono text-[14px] leading-[18px] shadow-[0_2px_6px_rgba(0,0,0,0.5)] outline-none placeholder:opacity-40 focus:shadow-[0_0_0_3px_rgba(185,255,102,0.3)]"
              style={{
                background: c.black,
                borderColor: c.white,
                color: c.white,
              }}
            />
          </label>

          {error ? (
            <p className="text-[12px] leading-[18px] text-[#FF4D5E]">{error}</p>
          ) : null}

          <button
            type="submit"
            disabled={login.isPending}
            className="relative h-10 w-full rounded text-[14px] font-medium leading-[18px] disabled:opacity-50"
            style={{
              background: c.lime,
              color: c.dark,
              boxShadow: "0 0 24px rgba(185,255,102,0.35)",
            }}
          >
            {login.isPending ? "Checking" : "Enter terminal"}
          </button>

          <p
            className="text-center text-[12px] leading-[18px]"
            style={{ color: muted }}
          >
            No public signup. Ask the desk for a UUID if you don’t have one.
          </p>
        </form>
      </section>
    </div>
  );
}
