import { writeFile } from "fs/promises";
import { dataFolder } from "../exposeDataPath";
import path from "path";
import { data } from "./storaData";
import { compressConstantSensors } from "../ai/compressData";

export const loggedDataPath = path.join(dataFolder, "logged-data.json");
export const loggedCompressedDataPath = path.join(dataFolder, "compressed-logged-data.json");

export const saveData = async () => {

    try {
        await writeFile(loggedDataPath, JSON.stringify(data, null, 2).replaceAll(" ",'').replaceAll("\n",""), "utf-8");
        await compressConstantSensors(data!)
        console.log("Data saved to data.json");
    }

    catch (err) {
        console.error("Error saving data:", err);
    }

}