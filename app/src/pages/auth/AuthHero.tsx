import BrandMark from "@/components/BrandMark";
import { positivus as c } from "./palette";

export const AUTH_TAGS = [
  "Advanced Technical Analysis/Charting Tools",
  "Community Feeds",
  "Customizable UI for Your Trading Style",
  "Customer Support",
];

/** Left-hand Positivus hero used by the live beta gate and the auth preview. */
export default function AuthHero() {
  return (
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
          <BrandMark
            variant="lockup"
            alt="Velaris"
            className="h-32 w-auto max-w-full object-contain object-left xl:h-44"
          />
          <h1 className="max-w-[16ch] font-sans text-[40px] font-extrabold leading-[1] tracking-[-0.03em] text-white xl:text-[72px] xl:leading-[80px]">
            Navigate the Markets with Confidence
          </h1>
          <div className="flex flex-wrap gap-4">
            {AUTH_TAGS.map(tag => (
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
          <BrandMark
            variant="wordmark"
            alt=""
            className="h-14 w-auto max-w-full object-contain xl:h-16"
          />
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
            <span style={{ color: "rgba(255,255,255,0.6)" }}> easily and </span>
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
  );
}
