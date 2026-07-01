import * as fs from "fs";
import * as path from "path";
import { app } from "electron";
import { GoogleGenAI, GenerateContentResponse, ThinkingLevel } from "@google/genai";

import { aiConfig } from "../../settings/aiConfig";

// ─── TYPES ─────────────────────────────────────────────────────────────────────

export interface DiagnosticInput {
  specs: string | null;
  processesHistory: {
    [key: string]: { from: number; to: number | null }[];
  };
  readings: {
    timeStamps: string[];
    readings: {
      readingType: string;
      readingId: number;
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

export interface PipelineResult {
  success: boolean;
  htmlReport?: string;
  outputPath?: string;
  error?: string;
  chat?: DiagnosticChat;
  stats: {
    logSizeMB: string;
    inputTokens?: number;
    outputTokens?: number;
    totalTokens?: number;
    analysisDurationMs: number;
    totalDurationMs: number;
  };
}

export interface PipelineOptions {
  logFilePath: string;
  geminiApiKey: string;
  systemPrompt: string;
  geminiModel?: string;
  outputDir?: string;
  technicianNotes?: string;
  onProgress?: (msg: string) => void;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  timestamp: Date;
}

// ─── SAFE TEXT EXTRACTOR ───────────────────────────────────────────────────────
// Handles blocked/empty responses from Gemini

function extractText(result: GenerateContentResponse): string {
  // Check for blocked content first
  const candidate = result.candidates?.[0];
  const blockReason = candidate?.finishReason;

  if (blockReason === "SAFETY" || blockReason === "RECITATION" || blockReason === "OTHER") {
    throw new Error(`Réponse bloquée par Gemini (raison: ${blockReason}). Le contenu peut violer les politiques de sécurité.`);
  }

  // Fallback check if there are no candidates at all
  if (!result.candidates || result.candidates.length === 0) {
    throw new Error("Réponse vide de Gemini — aucun candidat retourné.");
  }

  // Iterate over all parts to assemble only the actual text blocks
  let accumulatedText = "";
  const parts = candidate?.content?.parts || [];

  for (const part of parts) {
    // Skip internal reasoning/thinking steps so they don't leak into your report
    if ('thought' in part && part.thought) {
      continue;
    }

    // Concatenate standard text parts
    if (part.text) {
      accumulatedText += part.text;
    }
  }

  // Validate that we actually extracted something
  if (!accumulatedText || accumulatedText.trim().length === 0) {
    throw new Error(`Réponse vide de Gemini (finishReason: ${blockReason || "UNKNOWN"}).`);
  }

  return accumulatedText.trim();
}

// ─── DIAGNOSTIC CHAT ───────────────────────────────────────────────────────────

export class DiagnosticChat {
  private ai: GoogleGenAI;
  private modelName: string;
  private systemPrompt: string;
  private history: { role: string; parts: { text: string }[] }[] = [];
  public messages: ChatMessage[] = [];

  constructor(
    ai: GoogleGenAI,
    modelName: string,
    systemPrompt: string,
    _logData: DiagnosticInput,
    _htmlReport: string,
    initialUserPrompt: string,
    initialAssistantResponse: string
  ) {
    this.ai = ai;
    this.modelName = modelName;
    this.systemPrompt = systemPrompt;

    this.history = [
      { role: "user", parts: [{ text: initialUserPrompt }] },
      { role: "model", parts: [{ text: initialAssistantResponse }] },
    ];

    this.messages.push({
      role: "assistant",
      content: "Rapport généré. Je suis disponible pour répondre à vos questions sur les données de cette session.",
      timestamp: new Date(),
    });
  }

  async sendMessage(
    userMessage: string,
    onProgress?: (msg: string) => void
  ): Promise<string> {
    console.log("Gemini réfléchit...");

    this.messages.push({
      role: "user",
      content: userMessage,
      timestamp: new Date(),
    });

    this.history.push({
      role: "user",
      parts: [{ text: userMessage }],
    });

    try {
      const result = await this.ai.models.generateContent({
        model: this.modelName,
        contents: this.history.map((h) => ({
          role: h.role,
          parts: h.parts,
        })),
        config: {
          temperature: 0.3,
          maxOutputTokens: 8192,
          systemInstruction: this.systemPrompt,
        },
      });

      // ✅ SAFE: validate before using
      const assistantText = extractText(result);

      this.history.push({
        role: "model",
        parts: [{ text: assistantText }],
      });

      this.messages.push({
        role: "assistant",
        content: assistantText,
        timestamp: new Date(),
      });

      const tokens = result.usageMetadata?.totalTokenCount;
      if (tokens) console.log(`   Tokens utilises : ${tokens.toLocaleString()}`);

      return assistantText;

    } catch (error) {
      // Rollback on error
      this.history.pop();
      this.messages.pop();

      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Erreur chat Gemini : ${message}`);
    }
  }

  async updateReport(
    userMessage: string,
    onProgress?: (msg: string) => void
  ): Promise<string> {
    console.log("Gemini mode édition...");

    this.messages.push({ role: "user", content: userMessage, timestamp: new Date() });
    this.history.push({ role: "user", parts: [{ text: userMessage }] });

    try {
      const editPrompt = fs.readFileSync(
        path.join(__dirname, "gemini_rapport_modification.md"), "utf-8"
      );

      const result = await this.ai.models.generateContent({
        model: this.modelName,
        contents: this.history.map((h) => ({ role: h.role, parts: h.parts })),
        config: {
          temperature: 0.2,
          maxOutputTokens: 32768,
          // ← systemInstruction switché vers le prompt d'édition
          systemInstruction: editPrompt,
        },
      });

      let assistantText = extractText(result);

      // Nettoyer si Gemini met des backticks autour du JSON
      assistantText = assistantText
        .replace(/^```json\s*/i, "")
        .replace(/^```\s*/i, "")
        .replace(/\s*```$/i, "")
        .trim();

      this.history.push({ role: "model", parts: [{ text: assistantText }] });
      this.messages.push({ role: "assistant", content: assistantText, timestamp: new Date() });

      const tokens = result.usageMetadata?.totalTokenCount;
      if (tokens) console.log(`   Tokens : ${tokens.toLocaleString()}`);

      return assistantText; // JSON string brut

    } catch (error) {
      this.history.pop();
      this.messages.pop();
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Erreur édition Gemini : ${message}`);
    }
  }


  clearChatHistory(): void {
    this.history = this.history.slice(0, 2);
    this.messages = this.messages.slice(0, 1);
  }

  get messageCount(): number {
    return this.messages.length;
  }
}

// ─── INTERNAL HELPERS ──────────────────────────────────────────────────────────

function getDefaultOutputDir(): string {
  try {
    return path.join(app.getPath("documents"), "DiagnosticReports");
  } catch {
    return path.join(process.env.USERPROFILE || process.cwd(), "Documents", "DiagnosticReports");
  }
}

function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

function buildPrompt(logData: DiagnosticInput, technicianNotes?: string): string {
  const logJson = JSON.stringify(logData, null, 0);
  let prompt = `## DONNÉES DE DIAGNOSTIC\n\n\`\`\`json\n${logJson}\n\`\`\`\n\n`;
  if (technicianNotes) {
    prompt += `## NOTES DU TECHNICIEN\n${technicianNotes}\n\n`;
  }
  prompt += `## INSTRUCTION\nAnalyse ce log de diagnostic hardware et génère le rapport HTML complet décrit dans tes instructions système.`;
  return prompt;
}

async function analyzeLog(
  ai: GoogleGenAI,
  modelName: string,
  systemPrompt: string,
  promptText: string,
  onProgress?: (msg: string) => void
): Promise<{
  html: string;
  inputTokens: number;
  outputTokens?: number;
  totalTokens?: number;
}> {
  console.log("Analyse Gemini en cours...");

  const result = await ai.models.generateContent({
    model: modelName,
    contents: promptText,
    config: {
      temperature: 0.1,
      maxOutputTokens: 65536,
      systemInstruction: systemPrompt,
      thinkingConfig: {
        thinkingLevel: ThinkingLevel.LOW,
        includeThoughts: false
      },

      httpOptions: {
        timeout: 300000,
      }
    },
  });

  console.log(result.usageMetadata);

  // ✅ SAFE: validate before using
  const rawText = extractText(result);

  const usage = result.usageMetadata;
  const finishReason = result.candidates?.[0]?.finishReason;

  console.log(`   Finish reason  : ${finishReason}`);
  if (usage) {
    console.log(`   Input tokens   : ${usage.promptTokenCount}`);
    console.log(`   Output tokens  : ${usage.candidatesTokenCount}`);
    console.log(`   Total tokens   : ${usage.totalTokenCount}`);
  }

  let html = rawText
    .replace(/^```html\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  const doctypeIndex = html.indexOf("<!DOCTYPE html>");
  if (doctypeIndex > 0) {
    console.log(`Raisonnement Gemini detece avant le HTML (${doctypeIndex} chars) — extrait automatiquement.`);
    html = html.slice(doctypeIndex);
  }

  // Final safety check: HTML must start with DOCTYPE
  if (!html.startsWith("<!DOCTYPE html>") && !html.startsWith("<html")) {
    throw new Error("Le rapport généré n'est pas un document HTML valide.");
  }

  return {
    html,
    inputTokens: usage?.promptTokenCount ?? estimateTokens(promptText),
    outputTokens: usage?.candidatesTokenCount,
    totalTokens: usage?.totalTokenCount,
  };
}

// ─── INJECTION DES DONNÉES CHART ───────────────────────────────────────────────

function injectChartData(html: string, data: DiagnosticInput): string {
  const labelsJson = JSON.stringify(data.readings.timeStamps);
  html = html.replace(/"<<LABELS>>"/g, labelsJson);

  for (const sensor of data.readings.readings) {
    const label = sensor.labelOriginal;
    const escapedLabel = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const placeholderRegex = new RegExp(`"<<${escapedLabel}>>"`, "g");

    if (placeholderRegex.test(html)) {
      const values = sensor.readings.value;
      const minVal = Math.min(...values);
      const maxVal = Math.max(...values);

      const filteredValues = values.filter((value, index) => {
        // Keep every 10th value (one per second if 100ms intervals)
        // OR keep the global min/max values
        return index % 10 === 0 || value === minVal || value === maxVal;
      });

      const valuesJson = JSON.stringify(filteredValues);
      html = html.replace(new RegExp(`"<<${escapedLabel}>>"`, "g"), valuesJson);
    }
  }

  const remaining = html.match(/"<<[^>]+>>"/g);
  if (remaining) {
    const missing = [...new Set(remaining)];
    console.warn(`Placeholders non resolus : ${missing.join(", ")}`);
    html = html.replace(/"<<[^>]+>>"/g, "null");
  }

  return html;
}

function saveReport(html: string, outputDir: string, onProgress?: (msg: string) => void): string {
  if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });

  const ts = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const filePath = path.join(outputDir, `rapport_diagnostic_${ts}.html`);
  fs.writeFileSync(filePath, html, "utf-8");
  console.log(`Rapport sauvegarde : ${filePath}`);
  return filePath;
}

// ─── PIPELINE PRINCIPAL ─────────────────────────────────────────────────────────

export async function runDiagnosticPipeline(
  options: PipelineOptions
): Promise<PipelineResult> {

  let {
    logFilePath,
    geminiApiKey,
    systemPrompt,
    outputDir = getDefaultOutputDir(),
    technicianNotes,
    onProgress,
  } = options;

  if (!fs.existsSync(logFilePath)) {
    return {
      success: false,
      error: `Fichier introuvable : ${logFilePath}`,
      stats: { logSizeMB: "0", analysisDurationMs: 0, totalDurationMs: 0 },
    };
  }

  const totalStart = Date.now();
  const stats = {
    logSizeMB: "0",
    inputTokens: undefined as number | undefined,
    outputTokens: undefined as number | undefined,
    totalTokens: undefined as number | undefined,
    analysisDurationMs: 0,
    totalDurationMs: 0,
  };

  const fileSize = fs.statSync(logFilePath).size;
  stats.logSizeMB = (fileSize / 1024 / 1024).toFixed(2);
  console.log(`Log : ${logFilePath} (${stats.logSizeMB} MB)`);

  let logData: DiagnosticInput;
  try {
    const raw = fs.readFileSync(logFilePath, "utf-8");
    logData = JSON.parse(raw);
  } catch (err) {
    return {
      success: false,
      error: `Erreur de lecture/parse JSON : ${err instanceof Error ? err.message : String(err)}`,
      stats: { logSizeMB: stats.logSizeMB, analysisDurationMs: 0, totalDurationMs: 0 },
    };
  }

  const promptText = buildPrompt(logData, technicianNotes);
  const estimatedTokens = estimateTokens(promptText);
  console.log(`Prompt estime : ~${estimatedTokens.toLocaleString()} tokens`);

  const MODEL_LIMIT = 1_000_000;
  const TOTAL_ESTIMATE = estimatedTokens + 3500;

  if (TOTAL_ESTIMATE > MODEL_LIMIT) {
    const msg =
      ` Contexte dépassé : ~${TOTAL_ESTIMATE.toLocaleString()} tokens > ${MODEL_LIMIT.toLocaleString()} limite.`;
    console.log(msg);
    return {
      success: false,
      error: msg,
      stats: { logSizeMB: stats.logSizeMB, analysisDurationMs: 0, totalDurationMs: 0 },
    };
  }

  const ai = new GoogleGenAI({ apiKey: geminiApiKey });
  const modelName = aiConfig.geminiModel;

  try {
    const analysisStart = Date.now();
    const { html, inputTokens, outputTokens, totalTokens } = await analyzeLog(
      ai, modelName, systemPrompt, promptText, onProgress
    );
    stats.analysisDurationMs = Date.now() - analysisStart;
    stats.inputTokens = inputTokens;
    stats.outputTokens = outputTokens;
    stats.totalTokens = totalTokens;

    console.log("Injection des donnees charts...");
    const htmlWithData = injectChartData(html, logData);

    const outputPath = saveReport(htmlWithData, outputDir, onProgress);
    stats.totalDurationMs = Date.now() - totalStart;

    console.log(
      `✅ Termine en ${(stats.totalDurationMs / 1000).toFixed(1)}s ` +
      `(analyse: ${(stats.analysisDurationMs / 1000).toFixed(1)}s)`
    );

    const chatInitialPrompt = promptText;
    const chatInitialResponse =
      `Rapport HTML généré avec succès.\n\n` +
      `Contexte mémorisé :\n` +
      `- Log de diagnostic complet (${stats.logSizeMB} MB)\n` +
      `- Rapport HTML généré\n\n` +
      `Je peux maintenant répondre à toutes vos questions sur cette session de diagnostic.`;

    const chat = new DiagnosticChat(
      ai,
      modelName,
      systemPrompt,
      logData,
      html,
      chatInitialPrompt,
      chatInitialResponse
    );

    return { success: true, htmlReport: html, outputPath, chat, stats };

  } catch (error) {
    stats.totalDurationMs = Date.now() - totalStart;
    const message = error instanceof Error ? error.message : String(error);
    console.log(`Erreur : ${message}`);
    return { success: false, error: message, stats };
  }
}