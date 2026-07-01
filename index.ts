import { app, BrowserWindow, dialog, screen as electronScreen, ipcMain, net, protocol, Tray } from 'electron';
import path from 'path';
import { executeCommand, runApp } from './services/executeCommand';
import { getAppsData } from './services/apps/getAppsData';
import { getModesData } from './services/getModesData';
import { getDataSample, getLatestData, setLogging, sharedMemReader } from './services/sensors/sharedMemReader';
import { mapSensorsWithAI } from './services/sensors/sensorMapper';
import { getDiskData } from './services/sensors/getDiscData';
import { deleteApp } from './services/apps/deleteApp';
import { addApp, readTools } from './services/apps/addApp';
import { dataFolder, getAddonPath } from './services/exposeDataPath';
import { startHWiNFO } from './services/hwinfo/start';
import { checkSensorMapping } from './services/sensors/checkMapping';
import { verifyDataFiles } from './services/checkCacheFiles';
import { createTray } from './services/tray/createTray';
import { initializeData, setStartingTime } from './services/sensors/storaData';
import { loggedCompressedDataPath, saveData } from './services/sensors/saveData';
import { DiagnosticChat, runDiagnosticPipeline } from './services/ai/pipeline';
import { readFile } from 'fs/promises';
import { aiConfig } from './settings/aiConfig';
import { pollingrate, pollingRateOptions, setPollingRate } from './settings/pollingRate';


const gotLock = app.requestSingleInstanceLock();

export let pollingRate : string | null = null;

export let mainWindow: BrowserWindow | null = null;

if (!gotLock) {
  app.quit();
  console.log("Other instance already running");
  process.exit(0);
} else {
  app.on('second-instance', () => {

    const windows = BrowserWindow.getAllWindows();

    if (windows.length) {
      windows.forEach((win) => {
        if (win) {
          if (win.isMinimized()) win.restore();
          win.focus();
        }
      });
    }
  })
}

const kiosk = require(getAddonPath('kiosk.node'));

let tray: Tray | null = null;

let displayBounds: Electron.Display[] = [];

const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

const createWindow = () => {
  const displays = electronScreen.getAllDisplays();
  displayBounds = displays;

  displays.forEach((display, index) => {
    const { x, y, width, height } = display.bounds;

    const win = new BrowserWindow({
      x, y, width, height,
      movable: false,
      frame: false,
      alwaysOnTop: false,
      autoHideMenuBar: false,
      enableLargerThanScreen: true,
      resizable: false,
      skipTaskbar: true,
      fullscreen: false,
      roundedCorners: false,
      show: false,
      focusable: true,
      webPreferences: {
        preload: path.join(__dirname, 'preload', 'preload.js'),
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        backgroundThrottling: false,
        additionalArguments: [
          `--display-index=${index}`,
          `--display-bounds=${JSON.stringify(display.bounds)}`,
          `--display-id=${display.id}`
        ]
      }
    });

    win.once('ready-to-show', () => win.show());

    mainWindow = display.bounds.x === 0 && display.bounds.y === 0 ? win : null;
    if (mainWindow) {

      win.webContents.on('did-finish-load', () => {
        console.log('[MAIN] Primary window finished loading, sending reset-logging-cache');
        win.webContents.send('reset-logging-cache');
      });
    }

    display.bounds.x === 0 && display.bounds.y === 0 ?
      win.loadFile(path.join(__dirname, "renderer", 'primary', 'index.html')).catch(e => console.error(e)) :
      win.loadFile(path.join(__dirname, 'renderer', 'secondary', 'index.html')).catch(e => console.error(e));

    const buffer = win.getNativeWindowHandle();
    const hwnd = buffer.readUInt32LE(0);

    kiosk.installOverlay(hwnd, index);

    win.webContents.setBackgroundThrottling(false);
  });
};


let readingInterval: number | null = null;


const handleIPC = async () => {
  ipcMain.on('refresh-windows', () => {
    try {
      BrowserWindow.getAllWindows().forEach((win) => {
        win.reload()
      });
    } catch (err) {
      console.error("Error refreshing windows:", err);
    }
  });

  ipcMain.handle('get-sensor-data', async () => {
    try {
      return await getLatestData();
    } catch (err) {
      console.error('Error getting sensor data:', err);
      throw err;
    }
  });

  ipcMain.handle('execute-command', async (event, command) => {
    try {
      executeCommand(command);
    } catch (err) {
      console.error('Error executing command:', err);
      throw err;
    }
  });

  ipcMain.handle('get-apps-data', async () => {
    try {
      return await getAppsData();
    } catch (err) {
      console.error('Error getting apps data:', err);
      throw err;
    }
  });

  ipcMain.handle('get-modes-data', async () => {
    try {
      return await getModesData();
    } catch (err) {
      console.error('Error getting modes data:', err);
      throw err;
    }
  });

  ipcMain.handle('get-readings', async () => {
    try {
      return await sharedMemReader();
    } catch (err) {
      console.error('Error getting readings:', err);
      throw err;
    }
  });

  ipcMain.handle('pick-file', async () => {
    try {
      const result = await dialog.showOpenDialog({
        properties: ['openFile'],
        filters: [{ name: 'Backgrounds', extensions: ['jpg', 'jpeg', 'png', 'webp', 'mp4', 'webm'] }]
      });
      return result.canceled ? null : result.filePaths[0];
    } catch (err) {
      console.error('Error picking file:', err);
      throw err;
    }
  });

  ipcMain.handle('pick-app', async () => {
    try {
      const result = await dialog.showOpenDialog({
        properties: ['openFile'],
        filters: [{ name: 'Applications', extensions: ['lnk', 'exe', 'bat', 'cmd', 'ps1'] }]
      });
      return result.canceled ? null : result.filePaths[0];
    } catch (err) {
      console.error('Error picking app:', err);
      throw err;
    }
  });

  const sensorMappingHandler = async () => {
    try {
      const dataSample = getDataSample();
      if (!dataSample) {
        console.log("No data sample available for mapping, retrying...");
        await delay(1500);
        return await sensorMappingHandler();
      }
      return await mapSensorsWithAI(dataSample);
    } catch (err) {
      console.error('Error in sensor mapping handler:', err);
      throw err;
    }
  }

  ipcMain.handle('request-sensors-mapping', sensorMappingHandler);

  ipcMain.handle('get-disc-data', async () => {
    try {
      return await getDiskData();
    } catch (err) {
      console.error('Error getting disk data:', err);
      throw err;
    }
  });


  ipcMain.handle('delete-app', async (event, paths: string[]) => {
    try {
      return await deleteApp(paths);
    } catch (err) {
      console.error('Error deleting app:', err);
      throw err;
    }
  });

  ipcMain.handle('add-app', async (event, appData: { path: string, displayedName: string }) => {
    try {
      return await addApp(appData);
    } catch (err) {
      console.error('Error adding app:', err);
      throw err;
    }
  });

  ipcMain.handle('get-display-bounds', () => {
    try {
      return displayBounds.map(d => d.bounds);
    } catch (err) {
      console.error('Error getting display bounds:', err);
      throw err;
    }
  });

  ipcMain.handle("run-app", async (event, appPath: string) => {
    try {
      runApp(appPath);
    } catch (err) {
      console.error('Error running app:', err);
      throw err;
    }
  });

  ipcMain.handle('imitate-desktop', async () => {
    try {
      return await readTools();
    } catch (err) {
      console.error('Error imitating desktop:', err);
      throw err;
    }
  });

  ipcMain.handle('start-logging', async () => {
    try {
      await initializeData();
      let startingTime = new Date();
      if (readingInterval) {
        clearInterval(readingInterval);
        setStartingTime(startingTime);
        readingInterval = setInterval(async () => {
          await sharedMemReader();
          await getLatestData();
        }, pollingRateOptions.pollingRateLimits[pollingrate].intervalMs) as unknown as number;
      }

      return startingTime

    } catch (err) {
      console.error('Error starting logging:', err);
      return err;
    }
  });

  ipcMain.handle('stop-logging', async () => {
    try {
      setLogging(false);
      await saveData();
    } catch (err) {
      console.error('Error stopping logging:', err);
      return err;
    }
  });

  let activeChat: DiagnosticChat | null = null;

  // ─── GÉNÉRATION DU RAPPORT ─────────────────────────────────────────────────────

  ipcMain.handle("generate-report", async (event, notes?: string) => {
    try {
      const result = await runDiagnosticPipeline({
        logFilePath: loggedCompressedDataPath,
        geminiApiKey: aiConfig.apiKey,
        systemPrompt: await readFile(path.join(__dirname, "services", "ai", "gemini_diagnostic_prompt.md"), "utf-8"),
        outputDir: path.join(dataFolder, "reports"),
        technicianNotes: notes,
        onProgress: (msg) => {
          // Envoyer le progress au renderer en temps réel
          BrowserWindow.getAllWindows().forEach((win) => {
            win.webContents.send("report-progress", msg);
          })
        },
      });

      if (!result.success || !result.outputPath || !result.chat) {
        throw new Error(result.error ?? "Échec génération rapport");
      }

      // Garder l'instance chat vivante dans le main process
      activeChat = result.chat;

      // Retourner seulement le chemin HTML au renderer
      return { success: true, reportPath: result.outputPath };

    } catch (err) {
      console.error("Error generating report:", err);
      return { success: false, error: String(err) };
    }
  });

  // ─── CHAT AVEC GEMINI ──────────────────────────────────────────────────────────

  ipcMain.handle("chat-send-message", async (_event, userMessage: string): Promise<{ success: boolean, reply?: string, error?: string }> => {

    try {

      if (!activeChat) {
        return { success: false, error: "Aucun rapport actif. Générez d'abord un rapport." };
      }

      const reply = await activeChat?.sendMessage(userMessage, (msg) => {
        mainWindow!.webContents.send("chat-progress", msg);
      })
      console.log("Chat reply:", reply);
      return { success: true, reply };

    } catch (err) {
      return { success: false, error: String(err) };
    }
  });

  ipcMain.handle("report-update", async (_event, userMessage: string): Promise<any> => {

    try {

      if (!activeChat) {
        return { success: false, error: "Aucun rapport actif. Générez d'abord un rapport." };
      }

      const reply = await activeChat?.updateReport(userMessage, (msg) => {
        mainWindow!.webContents.send("chat-progress", msg);
      })
      console.log("Chat reply:", reply);
      return { success: true, reply };

    } catch (err) {
      return { success: false, error: String(err) };
    }
  });

  // ─── HISTORIQUE DU CHAT ────────────────────────────────────────────────────────

  ipcMain.handle("chat-get-history", () => {
    if (!activeChat) return [];
    return activeChat.messages; // ChatMessage[]
  });

  ipcMain.handle("chat-clear", () => {
    activeChat?.clearChatHistory();
    return { success: true };
  });

  ipcMain.handle("get-polling-rates", async () => {
    console.log("polling rates requested")
    const rates = pollingRateOptions.pollingRateLimits;
    return rates;
  })

  ipcMain.handle("set-polling-rates", async (event, rate: "2Hz" | "1Hz" | "0.5Hz" | "0.3Hz" | "0.1Hz") => {
    pollingRate = rate;
    setPollingRate(rate);
    return { success: true };
  })

}


const cleanupNativeTweaks = () => {
  try {

    if (kiosk && typeof kiosk.forceRestoreAll === 'function') {
      kiosk.forceRestoreAll();
    } else {

      if (kiosk && typeof kiosk.uninstallKiosk === 'function') {
        kiosk.uninstallKiosk();
      }
      if (kiosk && typeof kiosk.restoreTaskbar === 'function') {
        kiosk.restoreTaskbar();
      }
    }
    tray?.destroy();
  } catch (error) {
    console.error("Failed to clean up native configurations cleanly:", error);
    try {
      executeCommand("explorer.exe");

    } catch (e) {
      console.error('Failed to restore the desktop:', e);
    }
  }
};

app.whenReady().then(async () => {
  try {
    protocol.handle("app", (request) => {
      // Ensure the path is within your intended static assets folder
      const safePath = path.join(dataFolder, 'reports', 'report.html');

      return net.fetch(`file://${safePath}`);
    });

    readingInterval = setInterval(async () => {
      await sharedMemReader();
      await getLatestData();
    }, pollingRateOptions.pollingRateLimits[pollingrate].intervalMs) as unknown as number;
    await verifyDataFiles();
    await checkSensorMapping();
    await startHWiNFO();
    createWindow();
    tray = createTray();
  }
  catch (err) {
    console.error("Startup error:", err);
    cleanupNativeTweaks();
    app.quit();
  }
}).catch((err) => {
  console.error("Startup error:", err);
  cleanupNativeTweaks();
  app.quit();
});

app.on('window-all-closed', () => {
  cleanupNativeTweaks();
  app.quit();
});

app.on("before-quit", () => {
  cleanupNativeTweaks();
});

process.on('uncaughtException', (err) => {
  console.error('Uncaught exception:', err);
  cleanupNativeTweaks();
  app.quit();
});

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled rejection:', reason);
  cleanupNativeTweaks();
});

handleIPC();


