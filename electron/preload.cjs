const { contextBridge, ipcRenderer } = require('electron')

// Ponte segura: expõe a API da base de dados SQLite à interface (React).
contextBridge.exposeInMainWorld('pontoRH', {
  isElectron: true,
  platform: process.platform,
  db: {
    snapshot: () => ipcRenderer.invoke('db:snapshot'),
    getAll: (table) => ipcRenderer.invoke('db:getAll', table),
    get: (table, id) => ipcRenderer.invoke('db:get', table, id),
    add: (table, obj) => ipcRenderer.invoke('db:add', table, obj),
    update: (table, id, changes) => ipcRenderer.invoke('db:update', table, id, changes),
    put: (table, obj) => ipcRenderer.invoke('db:put', table, obj),
    bulkAdd: (table, objs) => ipcRenderer.invoke('db:bulkAdd', table, objs),
    bulkUpdate: (table, items) => ipcRenderer.invoke('db:bulkUpdate', table, items),
    bulkRemove: (table, ids) => ipcRenderer.invoke('db:bulkRemove', table, ids),
    remove: (table, id) => ipcRenderer.invoke('db:remove', table, id),
    clear: (table) => ipcRenderer.invoke('db:clear', table),
    count: (table) => ipcRenderer.invoke('db:count', table),
    filePath: () => ipcRenderer.invoke('db:filePath'),
  },
})
