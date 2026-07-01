import { DiagnosticInput } from "../../types";




export const buildPrompt =(
  logData: DiagnosticInput,
  technicianNotes?: string
): string  => {
  const logJson = JSON.stringify(logData, null, 0); // minified, no whitespace

  let prompt = `## DONNÉES DE DIAGNOSTIC\n\n\`\`\`json\n${logJson}\n\`\`\`\n\n`;

  if (technicianNotes) {
    prompt += `## NOTES DU TECHNICIEN\n${technicianNotes}\n\n`;
  }

  prompt += `## INSTRUCTION\nAnalyse ce log de diagnostic hardware et génère le rapport HTML complet décrit dans tes instructions système.`;

  return prompt;
}