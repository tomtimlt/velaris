import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import './index.css'
import { TRPCProvider } from "@/providers/trpc"
import { BRAND } from "@/lib/brand"
import App from './App.tsx'
import { Analytics } from '@vercel/analytics/react'

document.title = BRAND

createRoot(document.getElementById('root')!).render(
  <BrowserRouter>
    <TRPCProvider>
      <App />
      <Analytics />
    </TRPCProvider>
  </BrowserRouter>,
)
