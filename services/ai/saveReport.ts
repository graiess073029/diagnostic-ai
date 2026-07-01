import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { fileExists } from "../exposeDataPath";



export const saveReport = async (
  html: string,
  outputDir: string,
  onProgress?: (msg: string) => void
): Promise<string> =>{
  if (!(await fileExists(outputDir))) await mkdir(outputDir, { recursive: true });

  const ts = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const filePath = path.join(outputDir, `report.html`);
  await writeFile(filePath, html, "utf-8");
  onProgress?.(`💾 Rapport sauvegardé : ${filePath}`);
  return filePath;
}