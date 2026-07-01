import { exec, ExecException, spawn } from 'child_process';
import { getData } from './sensors/storaData';
import path from 'path';

export const executeCommand = (command: string) => {
    exec(command, { shell: "cmd" }, (error: ExecException | null, stdout, stderr) => {
        console.log("Executed command:", command);
        if (error) {
            console.error(`Error executing command: ${error.message}`);
            return;
        }
    });
}

export const runApp = (appPath: string): void => {

    try{
            const appName = path.basename(appPath, path.extname(appPath)) || "UnknownApp";
    const processesHistory = getData().processesHistory;

    const appHistory = processesHistory[appName];
    if (appHistory && appHistory.length > 0) {
        const lastRun = appHistory[appHistory.length - 1];

        if (lastRun.to === null) {
            console.warn(`[SHELL] ${appName} is already running. Blocking duplicate instance.`);
            return;
        }
    }

    const child = spawn(appPath, [], {
        detached: true,
        shell: true,
        stdio: "ignore"
    });

    const trackingBlock = {
        from: Date.now(),
        to: null as number | null
    };

    child.on("spawn", () => {
        trackingBlock.from = Date.now();

        if (!processesHistory[appName]) {
            processesHistory[appName] = [];
        }
        processesHistory[appName].push(trackingBlock);

        console.log(`[SHELL] Tracked start for ${appName}. PID: ${child.pid}`);
    });

    child.on("exit", (code) => {
        trackingBlock.to = Date.now();
        console.log(`[SHELL] Tracked exit for ${appName}. Exit Code: ${code}`);
    });

    child.on("error", (err) => {
        console.error(`[SHELL] Failed to launch application at "${appPath}":`, err.message);
        if (processesHistory[appName]) {
            processesHistory[appName] = processesHistory[appName].filter(t => t !== trackingBlock);
        }
    });

    child.unref(); 

    }

    catch (err) {
        if ((err as Error).message === "Not initialized") {
            executeCommand(appPath);
            return;
        }
    }
};
