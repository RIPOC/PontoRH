import { useState } from 'react'
import { useLiveQuery } from '../db/localData'
import { db } from '../db/database'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { CompanyModal } from '../components/companies/CompanyModal'
import { Empresa } from '../types/enums'
import type { Company } from '../types/entities'
import { minutesToHHMM } from '../utils/timeUtils'
import { Building2, Pencil } from 'lucide-react'

export function CompaniesPage() {
  const [editCompany, setEditCompany] = useState<Company | null>(null)

  const companies = useLiveQuery(() => db.companies.toArray(), [])
  const employees = useLiveQuery(() => db.employees.toArray(), [])

  const getCount = (empresa: Empresa) =>
    employees?.filter(e => e.empresa === empresa).length ?? 0

  const getUnconfigured = (empresa: Empresa) =>
    employees?.filter(e => e.empresa === empresa && e.horarioPorConfigurar).length ?? 0

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Empresas</h1>
        <p className="text-gray-500 text-sm mt-0.5">Configuração de horários padrão por empresa</p>
      </div>

      <div className="grid sm:grid-cols-2 gap-5">
        {(companies ?? []).map(c => {
          const unconfigured = getUnconfigured(c.nome)
          return (
            <Card key={c.id} className="space-y-4">
              <div className="flex items-start justify-between">
                <div className="flex items-start gap-3">
                  <div className={`p-2 rounded-lg ${c.nome === Empresa.MaxLac ? 'bg-blue-100' : 'bg-purple-100'}`}>
                    <Building2 className={`w-5 h-5 ${c.nome === Empresa.MaxLac ? 'text-blue-600' : 'text-purple-600'}`} />
                  </div>
                  <div>
                    <h3 className="font-semibold text-gray-900">{c.nome}</h3>
                    <p className="text-xs text-gray-400 mt-0.5">{getCount(c.nome)} trabalhadores</p>
                    {unconfigured > 0 && (
                      <p className="text-xs text-orange-500 mt-0.5">{unconfigured} com horário por configurar</p>
                    )}
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<Pencil className="w-3.5 h-3.5" />}
                  onClick={() => setEditCompany(c)}
                >
                  Editar
                </Button>
              </div>

              <div className="grid grid-cols-2 gap-3 text-sm">
                {[
                  { label: 'Entrada', value: c.horarioEntradaPadrao },
                  { label: 'Saída', value: c.horarioSaidaPadrao },
                  { label: 'Início almoço', value: c.horarioInicioAlmocoPadrao ?? '—' },
                  { label: 'Fim almoço', value: c.horarioFimAlmocoPadrao ?? '—' },
                  { label: 'Almoço', value: `${c.duracaoAlmocoPadraoMin} min` },
                  { label: 'Horas normais', value: minutesToHHMM(c.horasNormaisDia) },
                  { label: 'Limiar extra', value: `+${c.limiarExtraMin} min` },
                  { label: 'Tol. entrada', value: `${c.toleranciaEntradaMin} min` },
                  { label: 'Tol. almoço', value: `${c.toleranciaRegressoAlmocoMin} min` },
                  { label: 'Pausa manhã', value: `${c.pausaManhaPermitidaMin} min` },
                ].map(({ label, value }) => (
                  <div key={label} className="bg-gray-50 rounded-lg p-2.5">
                    <p className="text-xs text-gray-500">{label}</p>
                    <p className="font-medium text-gray-800 font-mono text-sm mt-0.5">{value}</p>
                  </div>
                ))}
              </div>
            </Card>
          )
        })}
      </div>

      <CompanyModal
        company={editCompany}
        open={editCompany !== null}
        onClose={() => setEditCompany(null)}
      />
    </div>
  )
}
