import { writeFile } from "fs/promises";
import { loggedCompressedDataPath } from "../sensors/saveData";


export interface DiagnosticInput {
  specs: string | null;
  processesHistory: {
    [key: string]: { from: number; to: number | null }[];
  };
  readings: {
    timeStamps: string[];
    readings: {
      readingType: string;
      labelOriginal: string;
      readings: {
        value: number[];
        valueMin: number;
        valueMax: number;
        valueAvg: number;
      };
    }[];
  };
}

/**
 * Collapses constant-value sensor arrays to a single value.
 * A sensor is considered "constant" if max - min <= threshold.
 * Default threshold: 0.01 (handles tiny float noise).
 */
export async function compressConstantSensors(
  data: DiagnosticInput,
  threshold: number = 0.01
) {

  const compressedData = {
    ...data,
    readings: {
      ...data.readings,
      readings: data.readings.readings.map((sensor) => {
        const range = sensor.readings.valueMax - sensor.readings.valueMin;
        const isConstant = range <= threshold;

        if (isConstant) {
          return {
            ...sensor,
            readings: {
              ...sensor.readings,
              // Collapse to single value — huge token savings
              value: [sensor.readings.valueAvg],
            },
          };
        }

        // Variable sensor: keep full array unchanged
        return sensor;
      }),
    },
  };

  await writeFile(loggedCompressedDataPath, JSON.stringify(compressedData, null, 2).replaceAll(' ','').replaceAll("\n",""), "utf-8");

}
