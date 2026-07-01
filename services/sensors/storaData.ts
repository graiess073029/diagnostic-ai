import { HWiNFOSnapshot, SensorReadingType } from "hwinfo-reader";
import { Data, Reading } from "../../types";
import { getSpecs } from "./getSensors";

import { BrowserWindow } from "electron";
import { getDataSample, setLogging } from "./sharedMemReader";
import { filterSensors, getCandidates } from "../ai/filterSensors";
import { mainWindow, pollingRate } from "../../index";
import { aiConfig } from "../../settings/aiConfig";
import { pollingRateOptions } from "../../settings/pollingRate";
import { saveData } from "./saveData";

const logSizeLimit : number = 1.4;

let startingTime : Date | null = null;
export const setStartingTime = (val : Date) => startingTime = val;

function getObjectSize(obj: object): number {
    const jsonString = JSON.stringify(obj);
    const encoder = new TextEncoder();
    return encoder.encode(jsonString).length / 1_000_000;
}

type ReadingGroup = {
    readingType: SensorReadingType;
    labelOriginal: string;
    readings: Reading;
};

const groupCache = new Map<string, ReadingGroup>();

export let data: Data | null = null;
let sensorsToLog: string[] | null = null;

export const initializeData = async (): Promise<void> => {

    try {

        mainWindow!.webContents.send("data-initializing")


        groupCache.clear();
        const specs = await getSpecs();

        data = {
            specs,
            processesHistory: {},
            readings: {
                timeStamps: [],
                readings: []
            }
        };

        if (!sensorsToLog) {
            const dataSample = getDataSample()!;
            const candidates = getCandidates(dataSample)
            const filteredSensors = await filterSensors(candidates, aiConfig.apiKey, aiConfig.geminiModel)

            if (filteredSensors instanceof Error) throw filterSensors
            sensorsToLog = filteredSensors;

        }

        setLogging(true);

        mainWindow!.webContents.send("logging-started")

    }

    catch (err) {
        mainWindow!.webContents.send("logging-error", (err as Error).message)
        console.log((err as Error).message)
        console.log("Data Failed to initialize")
    }





};

const getCacheKey = (sensorIndex: number, readingId: number): string =>
    `${sensorIndex}-${readingId}`;

export const addReading = (reading: HWiNFOSnapshot): void => {
    
    if (!data) throw new Error("Call initializeData() before addReading()");
    if (!reading?.readings) return;

    let logSize = getObjectSize(data);
    if(logSize >= logSizeLimit) throw new Error("Yezi w fok el log walla 9ad rasi")


    const lastUpdate = Number(reading.lastUpdate) * 1000;
    data.readings.timeStamps.push(new Date(lastUpdate).toISOString());

    for (const readSensor of reading.readings) {

        if (!sensorsToLog?.includes(readSensor.labelOriginal)) continue;

        const cacheKey = getCacheKey(readSensor.sensorIndex, readSensor.readingId);
        let targetGroup = groupCache.get(cacheKey);

        if (!targetGroup) {
            targetGroup = {
                readingType: readSensor.readingType,
                labelOriginal: readSensor.labelOriginal,
                readings: { value: [], valueMin: -1, valueMax: -1, valueAvg: -1 }
            };
            data.readings.readings.push(targetGroup);
            groupCache.set(cacheKey, targetGroup);
        }

        targetGroup.readings.value.push(Number(readSensor.value.toFixed(2)));
        targetGroup.readings.valueMin = Number(readSensor.valueMin.toFixed(2));
        targetGroup.readings.valueMax = Number(readSensor.valueMax.toFixed(2));
        targetGroup.readings.valueAvg = Number(readSensor.valueAvg.toFixed(2));
    }

    logSize = getObjectSize(data);
    const timeSpent = (new Date()).getTime() - (startingTime as Date).getTime()


    // Broadcast infos
    BrowserWindow.getAllWindows().forEach((win) => {
        try {
            win.webContents.send("logging-progress",{timeSpent,logSize})
        } catch (err) {
            console.error("Error sending size-update:", err);
        }
    });
};

export const getData = (): Data => {
    if (!data) throw new Error("Not initialized");
    return data;
};


setInterval(async () => {
    let timeSpent = new Date().getTime() - (startingTime as Date).getTime();
    if (pollingRate && timeSpent > pollingRateOptions.pollingRateLimits[pollingRate as keyof typeof pollingRateOptions.pollingRateLimits].maxDurationMs) {
        setLogging(false)
        await saveData();
        mainWindow!.webContents.send("logging-error","Logging stopped due to exceeding the maximum duration for the selected polling rate.")
    };
},1000)