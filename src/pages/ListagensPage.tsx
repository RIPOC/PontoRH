import { Link } from 'react-router-dom'
import { BarChart2 } from 'lucide-react'
import { Card } from '../components/ui/Card'

const REPORTS = [
  {
    to: '/listagens/resumo-mensal',
    icon: BarChart2,
    title: 'Resumo Mensal por Empresa',
    description: 'Férias, faltas por classificação, formação e horas extras por trabalhador no período seleccionado.',
  },
]

export function ListagensPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Listagens</h1>
        <p className="text-gray-500 mt-1 text-sm">Relatórios e resumos para análise ou impressão</p>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {REPORTS.map(r => (
          <Link key={r.to} to={r.to} className="block group">
            <Card className="group-hover:border-blue-300 group-hover:shadow-md transition-all h-full">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center shrink-0 group-hover:bg-blue-100 transition-colors">
                  <r.icon className="w-5 h-5 text-blue-600" />
                </div>
                <div>
                  <p className="font-semibold text-gray-900 text-sm group-hover:text-blue-700 transition-colors">
                    {r.title}
                  </p>
                  <p className="text-xs text-gray-500 mt-0.5 leading-relaxed">{r.description}</p>
                </div>
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  )
}
