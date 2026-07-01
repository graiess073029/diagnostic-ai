import { DOMElements } from "../../../shared/scripts/elements.js";
import { setChatting } from "./settingsHandlers.js";
import { removeLoading, setError, spawnLoading } from "./settingsHandlers.js";

const loadinginnerHtml = `<div class="ai-loader"></div>`;



// @ts-ignore
const markdownConverter = new showdown.Converter();


export const addAiHandlers = () => {

  let notes: string | undefined = undefined;

  let updateReport: boolean = false;

  const setUpdateReport = (val: boolean) => updateReport = val;

  DOMElements.generateReport.addEventListener("click", async () => {
    DOMElements.settings.style.display = "none";
    DOMElements.notes.style.display = "flex";
  });

  DOMElements.notesInput?.addEventListener("input", (e) => {
    const target = e.target as HTMLInputElement;
    notes = target.value;
  });

  DOMElements.saveNotes.addEventListener("click", async () => {
    try {

      spawnLoading();
      DOMElements.notes.style.display = "none";
      const res = await window.api.generateReport(notes);

      removeLoading();
      DOMElements.generateReport.disabled = true;
      DOMElements.settings.style.display = "none";
      DOMElements.loading.style.display = "none";

      if (!res.success) {
        setError(true);
        DOMElements.errorLabel.textContent = "An error Happened while generating the report";
        DOMElements.sensorError.style.display = "flex";
        DOMElements.hardware.style.display = "none";
        DOMElements.header.style.display = "none";
      } else {
        setChatting(true);
        DOMElements.hardware.style.display = "none";
        DOMElements.header.style.display = "flex";
        DOMElements.container.style.display = "none";
        DOMElements.chat.style.display = "flex";

        if (!DOMElements.report) {
           window.localStorage.setItem("reportPath", res.reportPath);
          DOMElements.report = document.createElement("iframe");
          DOMElements.report.id = "report";
          DOMElements.appsSection.appendChild(DOMElements.report);
        }

        DOMElements.report.src = res.reportPath;
        DOMElements.aiChat.style.display = "flex";
      }
    } catch (err) {
      console.error("Report generation failed:", err);
    }
  });

  DOMElements.reportUpdate.addEventListener("click", () => {
    setUpdateReport(!updateReport);
     if(updateReport) DOMElements.reportUpdate.classList.add("updateReport");
     else DOMElements.reportUpdate.classList.remove("updateReport");
  });

  DOMElements.chatInput?.addEventListener("input", (e) => {
    const target = e.target as HTMLInputElement;
    DOMElements.sendChat.disabled = target.value.trim().length === 0;
  });

  DOMElements.sendChat?.addEventListener("click", async () => {

    const messageText = DOMElements.chatInput.value.trim();

    if (!messageText) {
      DOMElements.sendChat.disabled = true;
      return;
    }

    // UI — message utilisateur
    const userDiv = document.createElement("div");
    const userContent = document.createElement("p");
    userContent.textContent = messageText;
    userDiv.appendChild(userContent);
    userDiv.classList.add("user", "message");
    DOMElements.chat.appendChild(userDiv);

    // Vider l'input
    DOMElements.chatInput.value = "";
    DOMElements.sendChat.disabled = true;

    // Loading indicator
    const loadingNode = (new DOMParser())
      .parseFromString(loadinginnerHtml, "text/html")
      .body.firstChild as HTMLElement;
    DOMElements.chat.appendChild(loadingNode);
    DOMElements.chat.scrollTop = DOMElements.chat.scrollHeight;


    try {
      // Envoyer le vrai message
      const reply = updateReport
        ? await window.api.reportUpdate(messageText)
        : await window.api.chatSend(messageText);

      DOMElements.chat.removeChild(loadingNode);
      DOMElements.sendChat.disabled = DOMElements.chatInput.value.trim().length === 0;

      if (!reply.success || reply.error) {
        setError(true);
        DOMElements.errorLabel.textContent = reply.error ?? "Erreur inconnue";
        return;
      }

      if (updateReport) {
        // Parser le JSON de réponse
        let editResponse: { message: string; edits: any[] };
        try {
          editResponse = JSON.parse(reply.reply ?? "{}");
        } catch {
          // Si le parsing échoue, afficher comme message normal
          editResponse = { message: reply.reply ?? "", edits: [] };
        }

        // Afficher le message dans le chat
        const aiDiv = document.createElement("div");
        aiDiv.classList.add("ai", "message");
        aiDiv.innerHTML = markdownConverter.makeHtml(editResponse.message);
        DOMElements.chat.appendChild(aiDiv);

        // Appliquer les modifications dans l'iframe
        const iframe = DOMElements.report as HTMLIFrameElement;
        const iframeDoc = iframe?.contentDocument;
        const iframeWin = iframe?.contentWindow as any;

        if (iframeDoc && iframeWin) {
          for (const edit of editResponse.edits ?? []) {
            // Modifier le HTML de la section
            if (edit.htmlContent) {
              const section = iframeDoc.getElementById(edit.sectionId);
              if (section) section.innerHTML = edit.htmlContent;
            }
            // Re-render les charts modifiés
            for (const chart of edit.chartUpdates ?? []) {
              if (chart.dataKey && chart.newData) {
                iframeWin[chart.dataKey] = chart.newData;
              }
              if (chart.renderFn && typeof iframeWin[chart.renderFn] === 'function') {
                iframeWin[chart.renderFn]();
              }
            }
          }
        }

      } else {
        // Chat normal
        const aiDiv = document.createElement("div");
        aiDiv.classList.add("ai", "message");
        aiDiv.innerHTML = markdownConverter.makeHtml(reply.reply ?? "");
        DOMElements.chat.appendChild(aiDiv);
      }

      DOMElements.chat.scrollTop = DOMElements.chat.scrollHeight;
    } catch (err) {
      DOMElements.chat.removeChild(loadingNode);
      console.error("Chat send failed:", err);
    }
  });

  window.api.onReportProgress(() => spawnLoading());
}