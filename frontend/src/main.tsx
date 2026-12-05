import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes } from 'react-router'
import '@fontsource-variable/inter'
import { FavoritesProvider } from './components/Favorites'
import { ArticlesPage, ArticlePage } from './pages/ArticlesPage'
import { CompanyPage } from './pages/CompanyPage'
import { CompaniesPage } from './pages/CompaniesPage'
import { FavoritesPage } from './pages/FavoritesPage'
import { Layout } from './components/Layout'
import { CatalogPage } from './pages/CatalogPage'
import { HomePage } from './pages/HomePage'
import { ListingPage, NotFoundPage } from './pages/ListingPage'
import { PlatformProvider } from './features/platform/Platform'
import { AccountPage } from './pages/AccountPage'
import { AnalyticsPage } from './pages/AnalyticsPage'
import './styles.css'
import './figma-pages.css'
import './workflow.css'

const RoutePage = lazy(() => import('./pages/RoutePage'))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter useTransitions={false}>
      <PlatformProvider>
        <FavoritesProvider>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<HomePage />} />
              <Route path="route" element={<Suspense fallback={<p role="status">Карта загружается…</p>}><RoutePage /></Suspense>} />
              <Route path="catalog" element={<CatalogPage />} />
              <Route path="listings/:id" element={<ListingPage />} />
              <Route path="account" element={<AccountPage />} />
              <Route path="analytics" element={<AnalyticsPage />} />
              <Route path="favorites" element={<FavoritesPage />} />
              <Route path="companies" element={<CompaniesPage />} />
              <Route path="companies/:id" element={<CompanyPage />} />
              <Route path="articles" element={<ArticlesPage />} />
              <Route path="articles/:id" element={<ArticlePage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </FavoritesProvider>
      </PlatformProvider>
    </BrowserRouter>
  </StrictMode>,
)
