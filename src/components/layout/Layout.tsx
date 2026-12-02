import { Outlet } from 'react-router-dom'
import { Sidebar } from './Sidebar'

export function Layout() {
  return (
    <div className="flex h-screen bg-gray-50 overflow-hidden print:block print:h-auto print:overflow-visible print:bg-white">
      <Sidebar />
      <main className="flex-1 overflow-y-auto print:overflow-visible">
        <div className="max-w-screen-2xl mx-auto px-6 py-6 print:max-w-none print:p-0">
          <Outlet />
        </div>
      </main>
    </div>
  )
}
