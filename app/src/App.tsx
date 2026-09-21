import { lazy, Suspense, useEffect, useState } from "react";
import { Navigate, Routes, Route, useLocation } from "react-router";
import { Analytics } from "@vercel/analytics/react";
import Layout from "@/components/Layout";
import PlaceholderPage from "@/components/PlaceholderPage";
import Presets from "@/pages/Presets";
import BetaLogin from "@/pages/BetaLogin";
import { hasEnteredTerminal, isBetaTest, readBetaSession } from "@/lib/beta";
import { ALL_NAV_ITEMS } from "@/lib/nav";
import { PAGE_COMPONENTS } from "@/pages/registry";
import { trpc } from "@/providers/trpc";

const Monitor = lazy(() => import("@/pages/Monitor"));
const AuthPreview = lazy(() => import("@/pages/auth/AuthPreview"));

function Heartbeat() {
  const beat = trpc.auth.heartbeat.useMutation();
  useEffect(() => {
    if (!readBetaSession()) return;
    beat.mutate();
    const id = window.setInterval(() => beat.mutate(), 30_000);
    return () => window.clearInterval(id);
    // Mount once for the signed-in session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}

export default function App() {
  const location = useLocation();
  const [needsLanding, setNeedsLanding] = useState(
    () => isBetaTest && !hasEnteredTerminal()
  );
  const Index = PAGE_COMPONENTS["/"];

  if (
    location.pathname === "/admin" ||
    location.pathname.startsWith("/admin/")
  ) {
    return <Navigate to="/" replace />;
  }

  if (needsLanding) {
    return <BetaLogin onEnter={() => setNeedsLanding(false)} />;
  }

  const previewMode =
    location.pathname === "/preview/signin"
      ? "signin"
      : location.pathname === "/preview/signup"
        ? "signup"
        : null;
  if (previewMode) {
    return (
      <Suspense fallback={null}>
        <AuthPreview key={previewMode} mode={previewMode} />
      </Suspense>
    );
  }

  return (
    <>
      {isBetaTest ? <Heartbeat /> : null}
      <Routes>
        <Route element={<Layout />}>
          <Route path="presets" element={<Presets />} />
          <Route
            path="monitor"
            element={
              <Suspense fallback={<div className="h-full bg-bg-app" />}>
                <Monitor />
              </Suspense>
            }
          />
          <Route index element={<Index />} />
          {ALL_NAV_ITEMS.filter(
            item => item.path !== "/" && item.path !== "/monitor"
          ).map(item => {
            const Page = PAGE_COMPONENTS[item.path];
            return (
              <Route
                key={item.path}
                path={item.path.slice(1)}
                element={
                  Page ? (
                    <Page />
                  ) : (
                    <PlaceholderPage title={item.label} icon={item.icon} />
                  )
                }
              />
            );
          })}
          <Route
            path="*"
            element={
              <PlaceholderPage
                title="Page not found"
                icon={ALL_NAV_ITEMS[0].icon}
              />
            }
          />
        </Route>
      </Routes>
      <Analytics />
    </>
  );
}
