import { useEffect, useState } from 'react'
import { NavLink } from 'react-router-dom'
import { clsx } from 'clsx'
import {
  LayoutDashboard, Upload, Building2, Users, Clock,
  AlertTriangle, Download, Settings, FileText, HardDrive, Database, PiggyBank,
} from 'lucide-react'
import { useLiveQuery, backendKind, dbFilePath } from '../../db/localData'
import { db } from '../../db/database'

const nav = [
  { to: '/',            icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/importar',    icon: Upload,           label: 'Importar Ficheiro' },
  { to: '/empresas',    icon: Building2,        label: 'Empresas' },
  { to: '/trabalhadores', icon: Users,          label: 'Trabalhadores' },
  { to: '/picagens',    icon: Clock,            label: 'Picagens' },
  { to: '/banco-horas', icon: PiggyBank,        label: 'Banco de Horas' },
  { to: '/alertas',     icon: AlertTriangle,    label: 'Alertas' },
  { to: '/exportar',    icon: Download,         label: 'Exportar' },
  { to: '/listagens',   icon: FileText,         label: 'Listagens' },
  { to: '/configuracoes', icon: Settings,       label: 'Configurações' },
]

// Indica onde os dados estão a ser gravados. Existe porque os dois modos usam
// armazenamentos separados: trabalho feito no browser não aparece na aplicação
// de secretária, e sem este aviso isso lê-se como "os dados desapareceram".
function BackendBadge() {
  const emFicheiro = backendKind() === 'sqlite'
  const [caminho, setCaminho] = useState('')

  useEffect(() => { dbFilePath().then(setCaminho).catch(() => setCaminho('')) }, [])

  const ficheiro = caminho.split(/[\\/]/).pop() || 'pontorh.db'
  const Icon = emFicheiro ? HardDrive : Database

  return (
    <div
      title={
        emFicheiro
          ? `Os dados estão gravados em ${caminho}`
          : 'Os dados estão em IndexedDB, apenas neste browser. É um armazenamento separado ' +
            'do ficheiro .db da aplicação de secretária — o que gravar aqui não aparece lá. ' +
            'Para trabalho a sério, abra pelo Electron.'
      }
      className={clsx(
        'flex items-start gap-1.5 rounded-md px-2 py-1.5 text-xs leading-tight',
        emFicheiro ? 'text-gray-500' : 'bg-amber-50 text-amber-700',
      )}
    >
      <Icon className="w-3.5 h-3.5 shrink-0 mt-px" />
      <span>
        {emFicheiro ? (
          <>SQLite · <span className="font-mono">{ficheiro}</span></>
        ) : (
          <>IndexedDB<br />guardado só neste browser</>
        )}
      </span>
    </div>
  )
}

export function Sidebar() {
  // Contador reativo: atualiza sempre que os alertas mudam (resolver, importar, etc.)
  const alertCount = useLiveQuery(() => db.alerts.where('resolvido').equals(0).count(), []) ?? 0

  return (
    <aside className="w-56 shrink-0 bg-white border-r border-gray-200 flex flex-col h-screen sticky top-0 print:hidden">
      {/* Logo */}
      <div className="px-4 py-5 border-b border-gray-100">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
            <Clock className="w-4 h-4 text-white" />
          </div>
          <div>
            <p className="text-sm font-bold text-gray-900 leading-none">PontoRH</p>
            <p className="text-xs text-gray-400 mt-0.5">Gestão de Picagens</p>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-2 py-3 overflow-y-auto space-y-0.5">
        {nav.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              clsx(
                'flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors',
                isActive
                  ? 'bg-blue-50 text-blue-700 font-medium'
                  : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900',
              )
            }
          >
            {({ isActive }) => (
              <>
                <Icon className={clsx('w-4 h-4 shrink-0', isActive ? 'text-blue-600' : 'text-gray-400')} />
                <span className="flex-1 truncate">{label}</span>
                {label === 'Alertas' && alertCount > 0 && (
                  <span className="bg-red-500 text-white text-xs rounded-full px-1.5 py-0.5 leading-none font-medium">
                    {alertCount > 99 ? '99+' : alertCount}
                  </span>
                )}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      {/* Footer */}
      <div className="px-3 py-3 border-t border-gray-100 space-y-1">
        <BackendBadge />
        <p className="text-xs text-gray-300 px-2">v1.0.0</p>
      </div>
    </aside>
  )
}
