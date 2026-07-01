import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('api', {

  getSensorsData: () => ipcRenderer.invoke('get-sensor-data'),

  refreshWindows: () => ipcRenderer.send('refresh-windows'),

  executeCommand: (command: string) => ipcRenderer.invoke('execute-command', command),

  getAppsData: () => ipcRenderer.invoke('get-apps-data'),

  getBackgroundsData: () => ipcRenderer.invoke('get-backgrounds-data'),

  getModesData: () => ipcRenderer.invoke('get-modes-data'),

  pickApp: () => ipcRenderer.invoke('pick-app'),

  readSharedMem: () => ipcRenderer.invoke('get-readings'),

  requestSensorsMapping: () => ipcRenderer.invoke('request-sensors-mapping'),

  getDiscData: () => ipcRenderer.invoke('get-disc-data'),

  deleteApp: (paths: string[]) => ipcRenderer.invoke('delete-app', paths),

  getSpecs: () => ipcRenderer.invoke('get-specs'),

  addApp: (app: { path: string, displayedName: string }) => ipcRenderer.invoke('add-app', app),

  onDiagnosticUpdate: (callback: (data: any) => void) => {
    ipcRenderer.on('monitoringData', (_event, value) => callback(value));
  },

  onAppAdd: (callback: (data: any) => void) => {
    ipcRenderer.on('add-app', (_event, value) => callback(value));
  },

  imitateDesktop: () => ipcRenderer.invoke('imitate-desktop'),

  onMappingError: (callback: (data: any) => void) => {
    ipcRenderer.on('mapping-error', (_event, value) => callback(value));
  },

  onMappingStart: (callback: (data: any) => void) => {
    ipcRenderer.on('mapping-start', (_event, value) => callback(value));
  },

  onMappingFinished: (callback: (data: any) => void) => {
    ipcRenderer.on('mapping-finished', (_event, value) => callback(value));
  },

  runApp: (appPath: string) => ipcRenderer.invoke('run-app', appPath),

  startLogging: () : Promise<void | Error> => ipcRenderer.invoke('start-logging'),

  onDataInitializing : (callback: () => void) => {
    ipcRenderer.on('data-initializing', (_event, value) => callback());
  },

  onLoggingStarted : (callback: () => void) => {
    ipcRenderer.on('logging-started', (_event, value) => callback());
  },

  onLoggingError : (callback: (err : string) => void) => {
    ipcRenderer.on('logging-error', (_event, err : string) => callback(err));
  },

  stopLogging: () => ipcRenderer.invoke('stop-logging'),


  onLoggingProgress: (callback: (size: number) => void) => {
    ipcRenderer.on('logging-progress', (_event, value) => callback(value));
  },

  sendReport: () => ipcRenderer.invoke('send-report'),

  generateReport: (notes : string) => ipcRenderer.invoke("generate-report",notes),
  chatSend: (msg: string) => ipcRenderer.invoke("chat-send-message", msg),
  chatGetHistory: () => ipcRenderer.invoke("chat-get-history"),
  chatClear: () => ipcRenderer.invoke("chat-clear"),

  onReportProgress: (cb: (msg: string) => void) =>
    ipcRenderer.on("report-progress", (_e, msg) => cb(msg)),
  onChatProgress: (cb: (msg: string) => void) =>
    ipcRenderer.on("chat-progress", (_e, msg) => cb(msg)),

  reportUpdate : (msg : string) => ipcRenderer.invoke("report-update",msg),

  getPollingRates : () => ipcRenderer.invoke("get-polling-rates"),

  setPollingRate : (rate : string) => ipcRenderer.invoke("set-polling-rates",rate),

  onResetLoggingCache : (cb : () => void) =>
    ipcRenderer.on("reset-logging-cache", (_e, msg) => cb()),


});