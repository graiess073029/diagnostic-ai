import { DOMElements } from "../../../shared/scripts/elements.js";
import { changeColors, iconSizeEventHandler, fontSizeEventHandler, OverlayEventHandler, changeFontSize, changeIconSize, changeOverlayOpacity } from "../../../shared/scripts/handlers/settingsHandlers.js";
import { Settings } from "../../../shared/scripts/types.js";
import { initSettings } from "../initSettings.js";

let settingsLoading: boolean = false;
export const setSettingLoading = (loading: boolean) => settingsLoading = loading

export let error: boolean = false;
export const setError = (value: boolean) => error = value

export let chatting = eval(window.localStorage.getItem("chatting") || "false");
export const setChatting = (value: boolean) => chatting = value

export let pollingRate = window.localStorage.getItem("loggingInterval") || "1Hz";
export const setPollingRate = (value: "2Hz" | "1Hz" | "0.5Hz" | "0.3Hz" | "0.1Hz") => {
  pollingRate = value;
  DOMElements.pollingRateDisplay.textContent = (parseFloat(value.replace("Hz", "")) > 1 ? parseInt(value.replace("Hz", "")) : parseFloat(value.replace("Hz", "")))  + " Hz";
  window.localStorage.setItem("loggingInterval", value);
  window.api.setPollingRate(value)
} 

export const spawnLoading = () => {
  DOMElements.settings.style.display = "none";
  DOMElements.settingsLoading.style.display = "flex";
  settingsLoading = true;
}

export const removeLoading = () => {
  DOMElements.blur.style.display = "none";
  DOMElements.settingsLoading.style.display = "none";
  settingsLoading = false;
}

export const settingsOnHold: Settings = {
  appSize: null,
  fontSize: null,
  overlayOpacity: null,
  textColor: null
}

const clearSettingsOnHold = () => {
  settingsOnHold.appSize = null;
  settingsOnHold.fontSize = null;
  settingsOnHold.overlayOpacity = null;
  settingsOnHold.textColor = null;
  initSettings();
}

const saveSettings = () => {
  debugger;
  if (settingsOnHold.textColor?.length) changeColors(settingsOnHold.textColor);
  if (settingsOnHold.appSize) iconSizeEventHandler(new Event(""), settingsOnHold.appSize);
  if (settingsOnHold.fontSize) fontSizeEventHandler(new Event(""), settingsOnHold.fontSize);
  if (settingsOnHold.overlayOpacity) OverlayEventHandler(new Event(""), settingsOnHold.overlayOpacity);
  clearSettingsOnHold();
}

const installPollingRates = async () => {

  try{

    const pollingRateOptions = await window.api.getPollingRates();

    Object.keys(pollingRateOptions).forEach((rate) => {

      const button = document.createElement("button");
      button.value = rate;
      button.textContent = (parseFloat(rate.replace("Hz", "")) > 1 ? parseInt(rate.replace("Hz", "")) : parseFloat(rate.replace("Hz", "")))  + " Hz";

      if (pollingRate && pollingRate === rate) button.disabled = true;

      button.addEventListener("click", (event) => {
        setPollingRate((event.target as HTMLButtonElement).value as "2Hz" | "1Hz" | "0.5Hz" | "0.3Hz" | "0.1Hz");
        button.disabled = true;
        Array.from(button.parentElement?.children ?? []).forEach((child) => {
          if (child !== button) (child as HTMLButtonElement).disabled = false;
        })
      })

      

      DOMElements.pollingRates.appendChild(button);
    })

  }

  catch(err){
    console.error((err as Error).message)
    DOMElements.startLogging.disabled = true;
  }

  
}

export const addSettingsHandlers = () => {

  installPollingRates();

  if (chatting) {
    const reportPath = window.localStorage.getItem("reportPath");


    DOMElements.hardware.style.display = "none";
    DOMElements.header.style.display = "flex";
    DOMElements.container.style.display = "none";
    DOMElements.chat.style.display = "flex";

    DOMElements.report = document.createElement("iframe");
    DOMElements.report.id = "report";
    DOMElements.appsSection.appendChild(DOMElements.report);


    DOMElements.report.src = reportPath as string;
    DOMElements.aiChat.style.display = "flex";


  }

  DOMElements.cardsColorPicker?.addEventListener("input", (event) => {
    let color = (event.target as HTMLInputElement)?.value as string;
    settingsOnHold.textColor = color;
  });

  DOMElements.appsSizeNumber?.addEventListener("input", iconSizeEventHandler);
  DOMElements.appsSizeRange?.addEventListener("input", iconSizeEventHandler);
  DOMElements.fontSizeNumber?.addEventListener("input", fontSizeEventHandler);
  DOMElements.fontSizeRange?.addEventListener("input", fontSizeEventHandler);

  DOMElements.mode?.addEventListener("click", (event) => {
    DOMElements.blur.style.display = "block";
    DOMElements.modesDiv.style.display = "flex";
    DOMElements.background.style.filter = "blur(8px)";
    DOMElements.root_inner.style.filter = "blur(8px)";
  });

  DOMElements.blur?.addEventListener("click", (event) => {
    if (!settingsLoading) {
      DOMElements.notes.style.display = "none";
      DOMElements.modesDiv.style.display = "none";
      DOMElements.blur.style.display = "none";
      DOMElements.settings.style.display = "none";
      DOMElements.appDeleter.style.display = "none";
      DOMElements.appNameSetter.style.display = "none"
      DOMElements.background.style.filter = "blur(0px)";
      DOMElements.root_inner.style.filter = "blur(0px)";
      clearSettingsOnHold();
    }
  });

  DOMElements.settingsBtn?.addEventListener("click", () => {
    DOMElements.blur.style.display = "block";
    DOMElements.settings.style.display = "flex";
  });

  DOMElements.overlayNumber?.addEventListener('input', OverlayEventHandler)
  DOMElements.overlayRange?.addEventListener('input', OverlayEventHandler)

  DOMElements.saveSettings?.addEventListener("click", (event) => {
    saveSettings();
    window.api.refreshWindows();
  })

  DOMElements.quitSettings?.addEventListener("click", (event) => {
    DOMElements.blur.style.display = "none";
    DOMElements.settings.style.display = "none";
    window.api.refreshWindows();
  })

  DOMElements.closeAppsDeleter?.addEventListener("click", (event) => {
    DOMElements.appDeleter.style.display = "none";
    DOMElements.appNameSetter.style.display = "none";
    DOMElements.settings.style.display = "flex";
  })

  DOMElements.newMapping.addEventListener("click", () => {
    DOMElements.sensorError.style.display = "none";
    DOMElements.hardware.style.display = "none";
    DOMElements.header.style.display = "none";

    if (window.navigator.onLine) {

      DOMElements.sensorMappingWaiting.style.display = "flex";
      DOMElements.loading.style.display = "none";

      window.api.requestSensorsMapping().then((sensorMap) => {
        window.localStorage.setItem("sensorsMap", JSON.stringify(sensorMap));
        window.api.refreshWindows();
      });

    }

    else {

      DOMElements.sensorError.style.display = "flex";
      DOMElements.errorLabel.textContent = "No Internet Connection. Please try later."

      setTimeout(() => {
        DOMElements.sensorError.style.display = "none";
        DOMElements.hardware.style.display = "flex";
        DOMElements.header.style.display = "flex";
      }, 5000)

    }

  })





}

const resizer = document.querySelector('.borderLine') as HTMLElement;
const leftPane = DOMElements.appsSection;
const rightPane = document.querySelector('section.monitoring') as HTMLElement;

let isResizing = false;

const windowWidth = window.innerWidth - 2;

resizer.addEventListener('mousedown', (e) => {
  e.preventDefault();
  isResizing = true;
  document.body.style.cursor = 'col-resize';
  document.body.style.userSelect = 'none';
});

document.addEventListener('mousemove', (e) => {
  if (!isResizing) return;

  const newWidth =
    e.clientX - leftPane.offsetLeft - resizer.offsetWidth / 2;

  if (newWidth >= 230 && (windowWidth - newWidth) >= windowWidth * 40 / 100) {
    leftPane.style.width = `${newWidth}px`;
    rightPane.style.width = `${windowWidth - newWidth}px`;
  }
});

document.addEventListener('mouseup', () => {
  isResizing = false;
  document.body.style.cursor = 'default';
  document.body.style.userSelect = '';
});