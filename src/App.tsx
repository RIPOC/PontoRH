import { useEffect } from 'react'
import { HashRouter, Routes, Route } from 'react-router-dom'
import { initDatabase, db } from './db/database'
import { settingsRepo } from './db/repositories/settingsRepo'
import { useAppStore } from './store/appStore'
import { Layout } from './components/layout/Layout'
import { DashboardPage } from './pages/DashboardPage'
import { ImportPage } from './pages/ImportPage'
import { CompaniesPage } from './pages/CompaniesPage'
import { EmployeesPage } from './pages/EmployeesPage'
import { EmployeeDetailPage } from './pages/EmployeeDetailPage'
import { TimeRecordsPage } from './pages/TimeRecordsPage'
import { AlertsPage } from './pages/AlertsPage'
import { ExportPage } from './pages/ExportPage'
import { SettingsPage } from './pages/SettingsPage'
import { ListagensPage } from './pages/ListagensPage'
import { ResumoMensalPage } from './pages/ResumoMensalPage'
import { BancoHorasPage } from './pages/BancoHorasPage'

export default function App() {
  const { setSettings, setCompanies, setAlertCount } = useAppStore()

  useEffect(() => {
    initDatabase().then(async () => {
      const [settings, companies, alertCount] = await Promise.all([
        settingsRepo.get(),
        db.companies.toArray(),
        db.alerts.where('resolvido').equals(0).count(),
      ])
      setSettings(settings)
      setCompanies(companies)
      setAlertCount(alertCount)
    })
  }, [setSettings, setCompanies, setAlertCount])

  return (
    <HashRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<DashboardPage />} />
          <Route path="importar" element={<ImportPage />} />
          <Route path="empresas" element={<CompaniesPage />} />
          <Route path="trabalhadores" element={<EmployeesPage />} />
          <Route path="trabalhadores/:id" element={<EmployeeDetailPage />} />
          <Route path="picagens" element={<TimeRecordsPage />} />
          <Route path="banco-horas" element={<BancoHorasPage />} />
          <Route path="alertas" element={<AlertsPage />} />
          <Route path="exportar" element={<ExportPage />} />
          <Route path="listagens" element={<ListagensPage />} />
          <Route path="listagens/resumo-mensal" element={<ResumoMensalPage />} />
          <Route path="configuracoes" element={<SettingsPage />} />
        </Route>
      </Routes>
    </HashRouter>
  )
}
