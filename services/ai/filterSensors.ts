import { GoogleGenAI, Type } from "@google/genai";
import { readFile } from "fs/promises";
import { HWiNFOSnapshot } from "hwinfo-reader";
import path from "path";
import { getSpecs } from "../sensors/getSensors";

export const getCandidates = (dataSample: HWiNFOSnapshot): string => {
  return dataSample.readings.map(s => s.labelOriginal).join("/");
};

export const filterSensors = async (
  candidates: string,
  geminiApiKey: string,
  geminiModel: string
): Promise<string[] | Error> => {
  try {
    const prompt = await readFile(
      path.join(__dirname, "gemini_sensorFiltering_prompt.md"),
      "utf-8"
    );

    const ai = new GoogleGenAI({ apiKey: geminiApiKey });

    const result = await ai.models.generateContent({
      model: geminiModel,
      contents: `${prompt}\n\nPC_SPECS: ${await getSpecs()}\n\nSENSORS_TO_FILTER:\n${candidates}\n\nCRITICAL: Return ONLY a raw JSON array of strings. Start with [ and end with ]. No other text.`,
      config: {
        temperature: 0.0,
        maxOutputTokens: 4196,
        responseMimeType: "application/json",
        thinkingConfig : {
          thinkingBudget : 0
        },
        responseSchema: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
      },
    });

    const response = result.text ?? "";

    let parsedResponse: string[];
    try {
      parsedResponse = JSON.parse(response);
      if (!Array.isArray(parsedResponse) || !parsedResponse.every(s => typeof s === "string")) {
        throw new Error("Response is not an array of strings");
      }
      return parsedResponse;
    } catch (err) {
      console.error("Gemini sent invalid JSON:", response);
      throw new Error(`Invalid JSON from Gemini: ${(err as Error).message}`);
    }

  } catch (err) {
    console.error("filterSensors error:", (err as Error).message);
    return err as Error;
  }
};