import { getDataSample } from "./sharedMemReader";

export const getSpecs = async () => {

    try{

        const dataSample = getDataSample();
        if (!dataSample) throw new Error("No data sample available");

        const specs = dataSample.sensors.map((sensor) => sensor.nameOriginal).join(" / ");

        return specs;

    }

    catch(err) {
        console.error((err as Error).message);
        return null;
    }

}