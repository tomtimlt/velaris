import { lazy, Suspense } from 'react'
import { Routes, Route } from 'react-router'
import Layout from '@/components/Layout'
import PlaceholderPage from '@/components/PlaceholderPage'
import Presets from '@/pages/Presets'
import { ALL_NAV_ITEMS } from '@/lib/nav'
import { PAGE_COMPONENTS } from '@/pages/registry'

const Monitor = lazy(() => import('@/pages/Monitor'))

export default function App() {
  const Index = PAGE_COMPONENTS['/']
  return (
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
        {ALL_NAV_ITEMS.filter((item) => item.path !== '/' && item.path !== '/monitor').map((item) => {
          const Page = PAGE_COMPONENTS[item.path]
          return (
            <Route
              key={item.path}
              path={item.path.slice(1)}
              element={Page ? <Page /> : <PlaceholderPage title={item.label} icon={item.icon} />}
            />
          )
        })}
        <Route
          path="*"
          element={<PlaceholderPage title="Page not found" icon={ALL_NAV_ITEMS[0].icon} />}
        />
      </Route>
    </Routes>
  )
}
