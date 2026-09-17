import { type FormEvent, type HTMLInputTypeAttribute, useState } from "react";
import { Link } from "react-router";
import { Moon } from "lucide-react";
import BrandMark from "@/components/BrandMark";
import { positivus as c } from "./palette";

const TAGS = [
  "Advanced Technical Analysis/Charting Tools",
  "Community Feeds",
  "Customizable UI for Your Trading Style",
  "Customer Support",
];

type Mode = "signin" | "signup";

export default function AuthPreview({ mode }: { mode: Mode }) {
  const isSignUp = mode === "signup";
  const [dark, setDark] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(false);
  const [notice, setNotice] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const bg = dark ? c.dark : c.grey;
  const fg = dark ? c.white : c.dark;
  const muted = dark ? "rgba(255,255,255,0.6)" : "rgba(25,26,35,0.55)";
  const fieldBg = dark ? c.black : c.white;
  const fieldBorder = dark ? c.white : c.dark;

  const onSocial = (provider: string) => {
    setNotice(
      `${provider} needs a Google Cloud OAuth client (or Facebook app). This preview is not wired.`
    );
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setNotice("Preview only — email/password auth is not connected yet.");
  };

  return (
    <div
      className="flex min-h-[100dvh] items-stretch"
      style={{ background: dark ? c.black : c.grey }}
    >
      <section className="hidden min-w-0 flex-1 p-3 lg:flex">
        <div className="relative flex h-full min-h-[640px] w-full flex-col justify-between overflow-hidden rounded p-16">
          <img
            src="/auth/hero.jpeg"
            alt=""
            width={2500}
            height={1666}
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div
            aria-hidden
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(155deg, rgba(185,255,102,0.42) 0%, rgba(25,26,35,0.55) 38%, #191A23 100%)",
            }}
          />
          <div className="relative z-10 flex flex-col gap-5">
            <h1 className="max-w-[16ch] font-sans text-[40px] font-extrabold leading-[1] tracking-[-0.03em] text-white xl:text-[72px] xl:leading-[80px]">
              Navigate the Markets with Confidence
            </h1>
            <div className="flex flex-wrap gap-4">
              {TAGS.map(tag => (
                <span
                  key={tag}
                  className="rounded-full border border-white px-5 py-3 text-[16px] leading-6 text-white shadow-[0_0_0_2px_rgba(255,255,255,0.12)]"
                  style={{
                    background:
                      "linear-gradient(180deg, rgba(255,255,255,0.3), rgba(255,255,255,0.08))",
                    backdropFilter: "blur(32px)",
                  }}
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>
          <div className="relative z-10 flex flex-col items-center gap-6 px-8 xl:px-[150px]">
            <img
              src="/auth/quote.svg"
              alt=""
              width={48}
              height={48}
              className="h-12 w-12"
            />
            <p className="text-center text-[16px] leading-[22px] text-white">
              <span style={{ color: "rgba(255,255,255,0.6)" }}>
                Game changing trading software that helped me{" "}
              </span>
              <span className="font-semibold">analysis market trends</span>
              <span style={{ color: "rgba(255,255,255,0.6)" }}>
                {" "}
                easily and{" "}
              </span>
              <span className="font-semibold">make better decisions</span>
            </p>
            <div className="flex flex-col items-center gap-2.5">
              <img
                src="/auth/avatar.png"
                alt=""
                width={48}
                height={48}
                className="h-12 w-12 rounded-full object-cover"
              />
              <p className="text-[14px] leading-[18px] text-white">
                Aaron O’Donnell
              </p>
              <span
                className="rounded-full px-2 py-0.5 text-[12px] leading-[18px]"
                style={{ background: "rgba(185,255,102,0.12)", color: c.lime }}
              >
                Pro Account
              </span>
            </div>
          </div>
        </div>
      </section>

      <section
        className="relative flex w-full shrink-0 flex-col items-center justify-center px-6 py-10 sm:px-10 lg:w-[575px]"
        style={{ background: bg, color: fg }}
      >
        <div className="absolute right-10 top-10 flex items-center gap-2">
          <Moon size={16} strokeWidth={2} color={fg} />
          <span
            id="auth-dark-label"
            className="text-[14px] font-medium leading-[18px]"
            style={{ color: fg }}
          >
            Dark Mode
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={dark}
            aria-labelledby="auth-dark-label"
            onClick={() => setDark(v => !v)}
            className="flex h-5 w-9 shrink-0 items-center rounded-full p-0.5"
            style={{ background: dark ? c.lime : c.dark }}
          >
            <span
              className={`block size-4 rounded-full transition-transform duration-200 ${
                dark ? "translate-x-4" : "translate-x-0"
              }`}
              style={{ background: dark ? c.dark : c.white }}
            />
          </button>
        </div>

        <form
          onSubmit={onSubmit}
          className="flex w-full max-w-[495px] flex-col gap-[22px]"
        >
          <div className="flex items-center gap-2.5 lg:hidden">
            <BrandMark className="h-9 w-9 shrink-0 object-contain" />
            <span className="text-[13px] font-bold uppercase tracking-[0.16em]">
              FuckTrader
            </span>
          </div>

          <div className="flex gap-4">
            <SocialButton
              label={isSignUp ? "Sign up with Google" : "Sign in with Google"}
              icon="/auth/google.svg"
              iconW={24.43}
              iconH={25}
              fg={fg}
              bg={fieldBg}
              border={fieldBorder}
              onClick={() => onSocial("Google")}
            />
            <SocialButton
              label={
                isSignUp ? "Sign up with Facebook" : "Sign in with Facebook"
              }
              icon="/auth/facebook.svg"
              iconW={24}
              iconH={24}
              fg={fg}
              bg={fieldBg}
              border={fieldBorder}
              onClick={() => onSocial("Facebook")}
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="h-px flex-1" style={{ background: muted }} />
            <span
              className="text-[14px] leading-[18px]"
              style={{ color: muted }}
            >
              or
            </span>
            <span className="h-px flex-1" style={{ background: muted }} />
          </div>

          {isSignUp ? (
            <div className="flex gap-6">
              <Field
                label="First Name"
                name="given-name"
                value={firstName}
                onChange={setFirstName}
                autoComplete="given-name"
                muted={muted}
                bg={fieldBg}
                border={fieldBorder}
                fg={fg}
              />
              <Field
                label="Last Name"
                name="family-name"
                value={lastName}
                onChange={setLastName}
                autoComplete="family-name"
                muted={muted}
                bg={fieldBg}
                border={fieldBorder}
                fg={fg}
              />
            </div>
          ) : null}

          <Field
            label="Email Address"
            name="email"
            type="email"
            value={email}
            onChange={setEmail}
            autoComplete="email"
            placeholder="you@example.com"
            muted={muted}
            bg={fieldBg}
            border={fieldBorder}
            fg={fg}
          />

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="auth-password"
              className="text-[14px] font-medium leading-[18px]"
              style={{ color: muted }}
            >
              Password
            </label>
            <div
              className="flex h-10 items-center gap-2 rounded-md border-[0.5px] px-3 shadow-[0_2px_6px_rgba(0,0,0,0.5)] focus-within:shadow-[0_0_0_3px_rgba(185,255,102,0.3)]"
              style={{ background: fieldBg, borderColor: fieldBorder }}
            >
              <input
                id="auth-password"
                name="password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={e => setPassword(e.target.value)}
                autoComplete={isSignUp ? "new-password" : "current-password"}
                className="h-full min-w-0 flex-1 bg-transparent text-[16px] leading-[18px] outline-none"
                style={{ color: fg }}
              />
              <button
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword(v => !v)}
                className="shrink-0"
              >
                <img
                  src="/auth/eye.svg"
                  alt=""
                  width={16}
                  height={16}
                  className="h-4 w-4"
                />
              </button>
            </div>
            {isSignUp ? (
              <span
                className="text-[16px] leading-[18px]"
                style={{ color: muted }}
              >
                At least 8 characters, with numbers and symbols.
              </span>
            ) : (
              <button
                type="button"
                className="self-start text-[12px] leading-[18px] underline"
                style={{ color: c.lime }}
                onClick={() =>
                  setNotice(
                    "Preview only — password reset is not connected yet."
                  )
                }
              >
                Forgot password?
              </button>
            )}
          </div>

          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              name="remember"
              checked={remember}
              onChange={e => setRemember(e.target.checked)}
              className="h-4 w-4 rounded-sm border"
              style={{ accentColor: c.lime, borderColor: muted }}
            />
            <span className="text-[16px] leading-[18px]" style={{ color: fg }}>
              Remember this device
            </span>
          </label>

          <button
            type="submit"
            className="relative h-10 w-full rounded font-medium text-[14px] leading-[18px]"
            style={{
              background: c.lime,
              color: c.dark,
              boxShadow: "0 0 24px rgba(185,255,102,0.35)",
            }}
          >
            {isSignUp ? "Create Account" : "Sign in"}
          </button>

          {notice ? (
            <p
              className="text-center text-[12px] leading-[18px]"
              style={{ color: muted }}
            >
              {notice}
            </p>
          ) : (
            <p
              className="text-center text-[12px] leading-[18px]"
              style={{ color: muted }}
            >
              By logging in, you agree to follow our{" "}
              <span className="underline" style={{ color: c.lime }}>
                terms of service
              </span>
            </p>
          )}

          <p
            className="text-center text-[12px] leading-[18px]"
            style={{ color: muted }}
          >
            {isSignUp ? "Already have an account? " : "New here? "}
            <Link
              to={isSignUp ? "/preview/signin" : "/preview/signup"}
              className="underline"
              style={{ color: c.lime }}
            >
              {isSignUp ? "Sign in" : "Create an account"}
            </Link>
          </p>
        </form>
      </section>
    </div>
  );
}

function SocialButton({
  label,
  icon,
  iconW,
  iconH,
  fg,
  bg,
  border,
  onClick,
}: {
  label: string;
  icon: string;
  iconW: number;
  iconH: number;
  fg: string;
  bg: string;
  border: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-12 min-w-0 flex-1 items-center justify-center gap-[15px] rounded-lg border-[0.5px] px-4 text-[16px] leading-[18px] shadow-[0_2px_3px_rgba(0,0,0,0.5)]"
      style={{ background: bg, borderColor: border, color: fg }}
    >
      <span className="truncate">{label}</span>
      <img
        src={icon}
        alt=""
        width={iconW}
        height={iconH}
        className="shrink-0"
        style={{ width: iconW, height: iconH }}
      />
    </button>
  );
}

function Field({
  label,
  name,
  value,
  onChange,
  muted,
  bg,
  border,
  fg,
  type = "text",
  placeholder,
  autoComplete,
}: {
  label: string;
  name: string;
  value: string;
  onChange: (v: string) => void;
  muted: string;
  bg: string;
  border: string;
  fg: string;
  type?: HTMLInputTypeAttribute;
  placeholder?: string;
  autoComplete?: string;
}) {
  return (
    <label className="flex min-w-0 flex-1 flex-col gap-1.5">
      <span
        className="text-[14px] font-medium leading-[18px]"
        style={{ color: muted }}
      >
        {label}
      </span>
      <input
        name={name}
        type={type}
        value={value}
        placeholder={placeholder}
        autoComplete={autoComplete}
        onChange={e => onChange(e.target.value)}
        className="h-10 w-full rounded-md border-[0.5px] px-3 text-[16px] leading-[18px] shadow-[0_2px_6px_rgba(0,0,0,0.5)] outline-none placeholder:opacity-60 focus:shadow-[0_0_0_3px_rgba(185,255,102,0.3)]"
        style={{ background: bg, borderColor: border, color: fg }}
      />
    </label>
  );
}
