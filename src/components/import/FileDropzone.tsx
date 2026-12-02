import { useCallback } from 'react'
import { useDropzone } from 'react-dropzone'
import { clsx } from 'clsx'
import { Upload, FileSpreadsheet, X } from 'lucide-react'

interface FileDropzoneProps {
  file: File | null
  onFile: (file: File) => void
  onClear: () => void
}

const ACCEPTED = {
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
  'application/vnd.ms-excel': ['.xls'],
  'text/csv': ['.csv'],
}

export function FileDropzone({ file, onFile, onClear }: FileDropzoneProps) {
  const onDrop = useCallback((accepted: File[]) => {
    if (accepted[0]) onFile(accepted[0])
  }, [onFile])

  const { getRootProps, getInputProps, isDragActive, isDragReject } = useDropzone({
    onDrop,
    accept: ACCEPTED,
    maxFiles: 1,
    multiple: false,
  })

  if (file) {
    return (
      <div className="border-2 border-green-300 bg-green-50 rounded-xl p-6 flex items-center gap-4">
        <div className="p-3 bg-green-100 rounded-lg">
          <FileSpreadsheet className="w-6 h-6 text-green-600" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-medium text-gray-900 truncate">{file.name}</p>
          <p className="text-sm text-gray-500 mt-0.5">
            {(file.size / 1024).toFixed(1)} KB · {file.name.split('.').pop()?.toUpperCase()}
          </p>
        </div>
        <button
          onClick={onClear}
          className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    )
  }

  return (
    <div
      {...getRootProps()}
      className={clsx(
        'border-2 border-dashed rounded-xl p-10 text-center cursor-pointer transition-colors',
        isDragActive && !isDragReject && 'border-blue-400 bg-blue-50',
        isDragReject && 'border-red-400 bg-red-50',
        !isDragActive && !isDragReject && 'border-gray-300 hover:border-blue-400 hover:bg-gray-50',
      )}
    >
      <input {...getInputProps()} />
      <div className="flex flex-col items-center gap-3">
        <div className={clsx(
          'w-14 h-14 rounded-full flex items-center justify-center',
          isDragActive ? 'bg-blue-100' : 'bg-gray-100',
        )}>
          <Upload className={clsx('w-6 h-6', isDragActive ? 'text-blue-500' : 'text-gray-400')} />
        </div>
        <div>
          <p className="font-medium text-gray-700">
            {isDragReject
              ? 'Formato não suportado'
              : isDragActive
              ? 'Solte o ficheiro aqui'
              : 'Arraste o ficheiro ou clique para seleccionar'}
          </p>
          <p className="text-sm text-gray-400 mt-1">
            Suporta CSV, XLS e XLSX · máx. 50 MB
          </p>
        </div>
      </div>
    </div>
  )
}
