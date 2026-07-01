import { DOMElements } from "../../../shared/scripts/elements.js";
import { removeLoading, setError, spawnLoading } from "./settingsHandlers.js";

export let logging = window.localStorage.getItem("logging") === "true";

export const addLoggingHandlers = () => {


  DOMElements.stopLogging.disabled = true;

  if (logging) {
    DOMElements.logging.style.display = "flex";
    DOMElements.stopLogging.disabled = false;
    DOMElements.startLogging.disabled = true;
    DOMElements.startingTime.textContent = window.localStorage.getItem("startingTime") as string;
  }

  else {
    DOMElements.logging.style.display = "none";
    DOMElements.stopLogging.disabled = true;
    DOMElements.startLogging.disabled = false;
  }


  DOMElements.startLogging?.addEventListener("click", async () => {
    const result = await window.api.startLogging();
    if (result instanceof Error) {
      DOMElements.hardware.style.display = "none";
      DOMElements.sensorError.style.display = "flex";
      DOMElements.errorLabel.textContent = result.message;
      DOMElements.header.style.display = "none";
      DOMElements.sensorMappingWaiting.style.display = "none";
      DOMElements.loading.style.display = "none";
    }
    else {
      debugger;
      window.localStorage.setItem("startingTime", result.toTimeString().split(" ")[0])
      DOMElements.startingTime.textContent = result.toTimeString().split(" ")[0];
    }
  });

  window.api.onDataInitializing(() => {
    spawnLoading()
  })

  window.api.onLoggingStarted(() => {

    removeLoading();
    DOMElements.stopLogging.disabled = false;
    DOMElements.startLogging.disabled = true;
    window.localStorage.setItem("logging", "true");
    DOMElements.logging.style.display = "flex";
  })

  window.api.onLoggingError((err) => {
    removeLoading();
    window.localStorage.setItem("logging", "false");
    DOMElements.hardware.style.display = "none";
    DOMElements.sensorError.style.display = "flex";
    DOMElements.errorLabel.textContent = err;
    setError(true);
    DOMElements.header.style.display = "none";
    DOMElements.sensorMappingWaiting.style.display = "none";
    DOMElements.loading.style.display = "none";
    DOMElements.logging.style.display = "none";
  })

  DOMElements.stopLogging?.addEventListener("click", () => {
    window.api.stopLogging();
    window.localStorage.setItem("logging", "false");
    DOMElements.generateReport.disabled = false;
    DOMElements.stopLogging.disabled = true;
    DOMElements.startLogging.disabled = false;
    DOMElements.logging.style.display = "none";
  });

  window.api.onLoggingProgress(({ logSize, timeSpent }) => {

    DOMElements.logSize.textContent = logSize.toFixed(2) + " MB"
    const hours = Math.floor(timeSpent / (1000 * 60 * 60));
    const minutes = Math.floor((timeSpent % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((timeSpent % (1000 * 60)) / 1000);
    const pad = (num: number) => num.toString().padStart(2, '0');
    const displayTime = `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
    DOMElements.timeSpent.textContent = displayTime;


  })

  window.api.onResetLoggingCache(() => {
    console.log('reset logging cache');
    DOMElements.logging.style.display = "none";
    window.localStorage.removeItem("logging");
    window.localStorage.removeItem("startingTime");
    //DOMElements.generateReport.disabled = false;
    DOMElements.stopLogging.disabled = true;
    DOMElements.startLogging.disabled = false;
    
  })


}