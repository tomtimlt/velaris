import { BrandFull } from "@/components/BrandMark";
import { enterTerminal } from "@/lib/beta";
import AuthHero from "@/pages/auth/AuthHero";
import { accentButtonStyle, brand as c } from "@/pages/auth/palette";

export default function BetaLogin({ onEnter }: { onEnter: () => void }) {
  const muted = "rgba(255,255,255,0.6)";

  const openTerminal = () => {
    enterTerminal();
    onEnter();
  };

  return (
    <div
      className="flex min-h-[100dvh] items-stretch"
      style={{ background: c.black }}
    >
      <AuthHero />

      <section
        className="relative flex w-full shrink-0 flex-col items-center justify-center px-6 py-10 sm:px-10 lg:w-[575px]"
        style={{ background: c.black, color: c.white }}
      >
        <div className="flex w-full max-w-[495px] flex-col gap-[22px]">
          <BrandFull
            onDark
            className="h-32 w-auto max-w-[240px] self-start object-contain object-left sm:h-40 sm:max-w-[300px]"
          />

          <div className="flex flex-col gap-2">
            <p
              className="text-[12px] font-semibold uppercase tracking-[0.18em]"
              style={{ color: c.accent }}
            >
              Beta testing
            </p>
            <h2 className="font-sans text-[32px] font-extrabold leading-9 tracking-[-0.03em] text-white">
              Welcome to the terminal
            </h2>
            <p className="text-[14px] leading-[18px]" style={{ color: muted }}>
              Invite only. Private beta of the Velaris desk.
            </p>
          </div>

          <button
            type="button"
            onClick={openTerminal}
            className="relative h-10 w-full rounded text-[14px] font-medium leading-[18px]"
            style={accentButtonStyle(true)}
          >
            Enter terminal
          </button>
        </div>
      </section>
    </div>
  );
}
