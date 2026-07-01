
import { injectApps } from "../../shared/scripts/appsInjection.js";
import { addModesHandlers, setMode } from "./handlers/modesHandlers.js";
import { addSettingsHandlers, mappingSensors } from "../../shared/scripts/handlers/settingsHandlers.js";
import { addSettingsHandlers as addSettingsHandlers2, error, chatting } from "./handlers/settingsHandlers.js";
import { initSettings } from "./initSettings.js";
import { fetchSensorsMap } from "../../shared/scripts/dataFetchers/sensorsMapFetcher.js";
import { addAppsHandlers } from "./handlers/appsHandlers.js";
import { LabelMapping, ModeObject, SensorsData } from "../../shared/scripts/types.js";
import { specsFetch } from "../../shared/scripts/dataFetchers/specsFetch.js";
import { DOMElements } from "../../shared/scripts/elements.js";
import { setCoresStructure, setFansStructure, setGpuStructure } from "../../shared/scripts/sensors/setStructure.js";
import { updateUi } from "../../shared/scripts/sensors/updateUi.js";
import { addAiHandlers } from "./handlers/aiHandlers.js";
import { addLoggingHandlers } from "./handlers/loggingHandlers.js";



const init = async () => {
  try {

    debugger;

    initSettings();
    addSettingsHandlers();
    addSettingsHandlers2();
    addAiHandlers();
    addLoggingHandlers();
    addModesHandlers();
    addAppsHandlers();
    injectApps();
    let specs = await specsFetch();
    DOMElements.cpuName.textContent = specs.cpu;
    await fetchSensorsMap().then((sensorsMap: LabelMapping) => {
      setCoresStructure(sensorsMap.cpu.cores.length);
      setFansStructure(sensorsMap);
      setGpuStructure(sensorsMap, specs)
    });
    const mode = (window.localStorage.getItem("mode") || "normal") as keyof ModeObject;
    setMode(mode);
    let lastUpdate: Date = new Date();
    window.api.onDiagnosticUpdate(async (data: SensorsData) => {
      lastUpdate = new Date();
      if (data && !mappingSensors && !chatting && !error) await updateUi(data)
    })

    setInterval(() => {
      const pollingRate = window.localStorage.getItem("pollingRate") || "1Hz";  
      const loggingInterval = (parseFloat(pollingRate.replace("Hz", "")) > 1 ? parseInt(pollingRate.replace("Hz", "")) : parseFloat(pollingRate.replace("Hz", ""))) * 1000 + 100;
      const logging = window.localStorage.getItem("logging") === "true";
      const timeSinceUpdate = Date.now() - lastUpdate.getTime();
      const threshold = logging ? loggingInterval : 1000;

      const shouldShowLoading = timeSinceUpdate > threshold && !mappingSensors && !chatting && !error;

      if (shouldShowLoading) {
        DOMElements.hardware.style.display = "none";
        DOMElements.header.style.display = "none";
        DOMElements.logging.style.display = "none";
        DOMElements.loading.style.display = "flex";
      } else if (logging) DOMElements.logging.style.display = "flex";
    }, 1000);

  } catch (err) {
    console.log(err);
    return;
  }

}

init();


