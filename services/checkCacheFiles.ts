import { app } from "electron";
import { mkdir, writeFile, access } from "fs/promises";
import path from "path";
import { readTools } from "./apps/addApp";
import { fileExists } from "./exposeDataPath";


export const verifyDataFiles = async () => {
  const userDataPath = app.getPath('userData');
  const dataFolder = path.join(userDataPath, 'data');

  if (!(await fileExists(dataFolder))) {
    await mkdir(dataFolder, { recursive: true });
  }

  const ensureFile = async (filePath: string, content: string) => {
    if (!(await fileExists(filePath))) {
      await mkdir(path.dirname(filePath), { recursive: true });
      await writeFile(filePath, content);
    }
  };

  const ensureDir = async (dirPath: string) => {
    try {
      await access(dirPath);
    } catch {
      await mkdir(dirPath, { recursive: true });
    }
  };

  await ensureDir(path.join(dataFolder, 'assets', 'images'));
  await ensureDir(path.join(dataFolder, 'assets', 'images', 'appsIcons'));

  await ensureFile(path.join(dataFolder, 'data.csv'), '');
  await ensureFile(path.join(dataFolder, 'sensorMapping.json'), JSON.stringify({}));



  if (!(await fileExists(path.join(dataFolder, 'data.JSON')))) {
    await writeFile(path.join(dataFolder, 'data.JSON'), "{}");
    await readTools();
  }

};