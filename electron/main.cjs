const { app, BrowserWindow, shell, ipcMain } = require('electron')
const path = require('path')
const fs = require('fs')
const dbmod = require('./db.cjs')

const DEV_SERVER_URL = process.env.ELECTRON_START_URL || 'http://localhost:5174'
const isDev = !app.isPackaged

let mainWindow = null

// ── Onde ficam os dados ───────────────────────────────────────────────────────
// A base de dados vive na pasta de dados do utilizador (%APPDATA%\<nome>). O nome
// dessa pasta vem do nome da aplicação e pode ter sido diferente em versões
// anteriores (em desenvolvimento ou instalada). Se, depois de actualizar, o programa
// procurasse noutra pasta, abria "vazio" como se os dados tivessem desaparecido.
// Por isso: se a pasta actual não tem dados mas existe outra conhecida que tem,
// usa-se essa. Uma pasta que já tem dados nunca é trocada por outra.
const PASTAS_CONHECIDAS = ['picagens-rh', 'PontoRH']
const TAMANHO_COM_DADOS = 100 * 1024 // uma base acabada de criar tem ~40 KB

function tamanhoDaBase(pasta) {
  try { return fs.statSync(path.join(pasta, 'pontorh.db')).size } catch { return 0 }
}

function escolherPastaDeDados() {
  const atual = app.getPath('userData')
  if (tamanhoDaBase(atual) >= TAMANHO_COM_DADOS) return atual
  const raiz = app.getPath('appData')
  const comDados = PASTAS_CONHECIDAS
    .map(nome => path.join(raiz, nome))
    .filter(p => path.resolve(p).toLowerCase() !== path.resolve(atual).toLowerCase())
    .filter(p => tamanhoDaBase(p) >= TAMANHO_COM_DADOS)
    .sort((a, b) => tamanhoDaBase(b) - tamanhoDaBase(a))
  return comDados[0] ?? atual
}

app.setPath('userData', escolherPastaDeDados())

// Cópia de segurança automática: antes de abrir a base pela primeira vez com cada
// versão nova do programa, guarda uma cópia (ficam as 5 mais recentes). Se uma
// actualização correr mal, há sempre um ponto para onde voltar. Nunca impede o arranque.
function copiaDeSegurancaAntesDeActualizar(ficheiroBase) {
  try {
    if (!fs.existsSync(ficheiroBase) || fs.statSync(ficheiroBase).size < TAMANHO_COM_DADOS) return
    const pasta = path.join(path.dirname(ficheiroBase), 'copias-de-seguranca')
    fs.mkdirSync(pasta, { recursive: true })
    const prefixo = `pontorh-v${app.getVersion()}-`
    if (fs.readdirSync(pasta).some(f => f.startsWith(prefixo))) return // já há uma para esta versão
    const agora = new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')
    fs.copyFileSync(ficheiroBase, path.join(pasta, `${prefixo}${agora}.db`))
    fs.readdirSync(pasta)
      .filter(f => f.endsWith('.db'))
      .sort()                                  // o nome leva a data: ordem alfabética = cronológica
      .reverse()
      .slice(5)
      .forEach(f => fs.unlinkSync(path.join(pasta, f)))
  } catch (e) {
    console.error('[PontoRH] não foi possível fazer a cópia de segurança:', e)
  }
}

function wasmDir() {
  // Pasta com os ficheiros .wasm do sql.js
  return isDev
    ? path.join(__dirname, '..', 'node_modules', 'sql.js', 'dist')
    : path.join(process.resourcesPath, 'sql.js', 'dist')
}

function dbFilePath() {
  // Ficheiro da base de dados na pasta de dados do utilizador (independente do browser)
  return path.join(app.getPath('userData'), 'pontorh.db')
}

// ── IPC: expõe as operações da base de dados à interface ──────────────────────
function registerDbIpc() {
  ipcMain.handle('db:snapshot', () => {
    const out = {}
    for (const t of dbmod.TABLES) out[t] = dbmod.getAll(t)
    return out
  })
  ipcMain.handle('db:getAll', (_e, table) => dbmod.getAll(table))
  ipcMain.handle('db:get', (_e, table, id) => dbmod.get(table, id))
  ipcMain.handle('db:add', (_e, table, obj) => dbmod.add(table, obj))
  ipcMain.handle('db:update', (_e, table, id, changes) => dbmod.update(table, id, changes))
  ipcMain.handle('db:put', (_e, table, obj) => dbmod.put(table, obj))
  ipcMain.handle('db:bulkAdd', (_e, table, objs) => dbmod.bulkAdd(table, objs))
  ipcMain.handle('db:bulkUpdate', (_e, table, items) => dbmod.bulkUpdate(table, items))
  ipcMain.handle('db:bulkRemove', (_e, table, ids) => dbmod.bulkRemove(table, ids))
  ipcMain.handle('db:remove', (_e, table, id) => dbmod.remove(table, id))
  ipcMain.handle('db:clear', (_e, table) => dbmod.clear(table))
  ipcMain.handle('db:count', (_e, table) => dbmod.count(table))
  ipcMain.handle('db:filePath', () => dbFilePath())
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    title: 'PontoRH',
    backgroundColor: '#f9fafb',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http')) {
      shell.openExternal(url)
      return { action: 'deny' }
    }
    return { action: 'allow' }
  })

  if (isDev) {
    loadDevServer()
    mainWindow.webContents.openDevTools({ mode: 'detach' })
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
  }

  mainWindow.on('closed', () => { mainWindow = null })
}

function loadDevServer(attempt = 0) {
  mainWindow.loadURL(DEV_SERVER_URL).catch(() => {
    if (attempt < 30) setTimeout(() => loadDevServer(attempt + 1), 500)
  })
}

app.whenReady().then(async () => {
  copiaDeSegurancaAntesDeActualizar(dbFilePath())
  await dbmod.init(dbFilePath(), wasmDir())
  registerDbIpc()
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
