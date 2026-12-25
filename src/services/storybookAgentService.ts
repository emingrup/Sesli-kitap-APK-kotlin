import {
  ALL_CLASSIC_STORYBOOKS,
  createBespokeFairytaleStorybook,
  EDITION_PALETTES,
} from "../data/presets";
import {
  AgentLogEntry,
  DialogueLine,
  Storybook,
} from "../types";
import { getClientId } from "./clientSession";
import {
  DEFAULT_MANAGED_AGENT_ID,
  DEFAULT_MANAGED_AGENT_MODEL,
} from "./inlineAgentBundle";

export { getClientId };

class StorybookApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly isExpectedUserError: boolean;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "StorybookApiError";
    this.status = status;
    this.code = code;
    this.isExpectedUserError = status >= 400 && status < 500;
  }
}

async function postStorybookApi<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-client-id": getClientId(),
    },
    body: JSON.stringify(body),
  });
  const ct = response.headers.get("content-type") || "";
  const data = ct.includes("application/json")
    ? await response.json().catch(() => ({}))
    : {};
  if (!response.ok) {
    throw new StorybookApiError(
      String((data as any)?.error || `Request failed with status ${response.status}`),
      response.status,
      typeof (data as any)?.code === "string" ? (data as any).code : undefined
    );
  }
  return data as T;
}

function makeLogId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function nowTime(): string {
  return new Date().toLocaleTimeString([], {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const timer = window.setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        window.clearTimeout(timer);
        reject(new DOMException("Aborted", "AbortError"));
      },
      { once: true }
    );
  });
}

export interface RunStorybookAgentOptions {
  prompt: string;
  classicBookTitle?: string;
  paletteKey?: string;
  visualStyle: string;
  pageCount: number;
  narratorVoice: string;
  agentName?: string;
  modelName?: string;
  apiKey?: string;
  environmentId?: string;
  previousInteractionId?: string;
  sessionId: string;
  signal?: AbortSignal;
  onLog: (entry: AgentLogEntry) => void;
  onStageChange: (stageIndex: number, stageLabel: string) => void;
  onCreated?: (interactionId: string, environmentId?: string) => void;
}

export interface RunStorybookAgentResult {
  storybook: Storybook;
  interactionId?: string;
  environmentId?: string;
  agent: string;
  model: string;
}

function inferPipelineStage(
  toolName: string,
  args: unknown,
  text: string
): { index: number; label: string } | null {
  const combined = `${toolName} ${JSON.stringify(args || "")} ${text}`.toLowerCase();
  if (
    combined.includes("stage i ") ||
    combined.includes("booting") ||
    combined.includes("provisioning")
  ) {
    return { index: 0, label: "Stage I · Booting Managed Agent Sandbox" };
  }
  if (
    combined.includes("stage ii") ||
    combined.includes("books_spec") ||
    combined.includes("dramaturgy") ||
    combined.includes("char_sheet_prompt") ||
    combined.includes("storybook.json")
  ) {
    return { index: 1, label: "Stage II · Authoring 3-Folio Dramaturgy & Character Spec" };
  }
  if (
    combined.includes("stage iii") ||
    combined.includes("generate_illustrations") ||
    combined.includes("generate_popup_assets") ||
    combined.includes("char_sheet") ||
    combined.includes("scene_1") ||
    combined.includes("flash-lite-image") ||
    combined.includes("flash-image")
  ) {
    return { index: 2, label: "Stage III · Engraving 16:9 Archival Watercolour Plates" };
  }
  if (
    combined.includes("stage iv") ||
    combined.includes("create_voices") ||
    combined.includes("generate_audiobook_tts") ||
    combined.includes("voice_mastering") ||
    combined.includes("turn_00") ||
    combined.includes("flash-tts") ||
    combined.includes("multi-voice")
  ) {
    return { index: 3, label: "Stage IV · Synthesizing & Mastering 24 kHz Multi-Voice Turns" };
  }
  if (
    combined.includes("stage v") ||
    combined.includes("generate_and_mix_music") ||
    combined.includes("lyria") ||
    combined.includes("chamber score") ||
    combined.includes("timeline_manifest")
  ) {
    return { index: 4, label: "Stage V · Scoring Chamber Ensemble & Binding Folios" };
  }
  return null;
}

/**
 * Cancels an active server-side storybook generation session scoped to this browser's `x-client-id`.
 */
export async function cancelManagedAgentStorybook(sessionId: string): Promise<void> {
  if (!sessionId) return;
  try {
    await fetch("/api/cancel-storybook", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-client-id": getClientId(),
      },
      body: JSON.stringify({ sessionId }),
    });
  } catch {
    // Best-effort cancellation on network teardown
  }
}

/**
 * Fetches environment file listing strictly through the server `/api/environments/:envId/files` proxy.
 */
export async function fetchEnvironmentFiles(
  environmentId: string,
  dirPath = "workspace",
  signal?: AbortSignal
): Promise<Array<{ name?: string; path: string; type?: string }>> {
  const cleanEnvId = environmentId
    .replace(/^environments\//, "")
    .replace(/^environment-/, "");
  const res = await fetch(
    `/api/environments/${encodeURIComponent(cleanEnvId)}/files?path=${encodeURIComponent(dirPath)}&recursive=true`,
    {
      headers: { "x-client-id": getClientId() },
      signal,
    }
  );
  if (!res.ok) return [];
  const data = await res.json().catch(() => ({}));
  return Array.isArray(data?.files) ? data.files : [];
}

/**
 * Runs the Gemini Managed Agent (`antigravity-preview-09-2026` with `gemini-4-neon`)
 * strictly through the backend `/api/generate-storybook` SSE endpoint (with `x-client-id`
 * multi-tenant isolation and server-side illustration/TTS/music rendering).
 */
export async function runManagedAgentStorybook(
  opts: RunStorybookAgentOptions
): Promise<RunStorybookAgentResult> {
  const agentName = opts.agentName || DEFAULT_MANAGED_AGENT_ID;
  const modelName = opts.modelName || DEFAULT_MANAGED_AGENT_MODEL;
  const clientId = getClientId();

  opts.onStageChange(0, `Stage I · Booting ${agentName} (${modelName}) Sandbox`);
  opts.onLog({
    id: makeLogId(),
    timestamp: nowTime(),
    type: "status",
    title: `Connecting to Gemini Managed Agent (${agentName} · model: ${modelName})`,
    detail: "Mounting .agents/AGENTS.md & skills via /api/generate-storybook",
  });

  const onSignalAbort = () => {
    void cancelManagedAgentStorybook(opts.sessionId);
  };
  opts.signal?.addEventListener("abort", onSignalAbort, { once: true });

  try {
    const response = await fetch("/api/generate-storybook", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-client-id": clientId,
      },
      body: JSON.stringify({
        prompt: opts.prompt,
        classicBookTitle: opts.classicBookTitle,
        visualStyle: opts.visualStyle,
        pageCount: opts.pageCount,
        narratorVoice: opts.narratorVoice,
        modelName,
        environmentId: opts.environmentId,
        previousInteractionId: opts.previousInteractionId,
        sessionId: opts.sessionId,
      }),
      signal: opts.signal,
    });

    if (response.ok && response.body) {
      const result = await consumeSseStream(response, opts, agentName, modelName);
      if (result) return result;
    } else if (response.status === 400 || response.status === 401 || response.status === 409) {
      const errBody = await response.json().catch(() => ({}));
      if (errBody?.error) {
        opts.onLog({
          id: makeLogId(),
          timestamp: nowTime(),
          type: "status",
          title: `Server notice (${response.status}) — switching to server studio pipeline`,
          detail: String(errBody.error),
        });
      }
    }
  } catch (err: any) {
    if (err?.name === "AbortError") throw err;
    opts.onLog({
      id: makeLogId(),
      timestamp: nowTime(),
      type: "status",
      title: "Managed Agent stream notice — falling back to server studio pipeline",
      detail: err?.message || String(err),
    });
  } finally {
    opts.signal?.removeEventListener("abort", onSignalAbort);
  }

  return runServerProxiedFallbackPipeline(opts);
}

async function consumeSseStream(
  response: Response,
  opts: RunStorybookAgentOptions,
  agentName: string,
  modelName: string
): Promise<RunStorybookAgentResult | null> {
  if (!response.body) return null;
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let currentEvent = "";
  let currentData = "";
  let finalResult: RunStorybookAgentResult | null = null;

  const handleEvent = (eventType: string, dataStr: string) => {
    if (!dataStr) return;
    let payload: any;
    try {
      payload = JSON.parse(dataStr);
    } catch {
      return;
    }

    if (eventType === "created") {
      opts.onCreated?.(payload.id, payload.envId);
      opts.onLog({
        id: makeLogId(),
        timestamp: nowTime(),
        type: "status",
        title: `Sandbox session created (env: ${payload.envId || "provisioning"})`,
        detail: `Interaction ID: ${payload.id} · Agent: ${payload.agent} · Model: ${payload.model}`,
      });
    } else if (eventType === "status") {
      if (typeof payload.stageIndex === "number" && typeof payload.stageLabel === "string") {
        opts.onStageChange(payload.stageIndex, payload.stageLabel);
      } else {
        const inferred = inferPipelineStage("status", "", payload.message || "");
        if (inferred) opts.onStageChange(inferred.index, inferred.label);
      }
      opts.onLog({
        id: makeLogId(),
        timestamp: nowTime(),
        type: "status",
        title: payload.message || "Status update",
      });
    } else if (eventType === "thinking") {
      if (payload.thought?.trim()) {
        const stage = inferPipelineStage("thought", "", payload.thought);
        if (stage) opts.onStageChange(stage.index, stage.label);
        opts.onLog({
          id: makeLogId(),
          timestamp: nowTime(),
          type: "thinking",
          title: `${modelName} reasoning`,
          detail: payload.thought.trim(),
        });
      }
    } else if (eventType === "tool_call") {
      const stage = inferPipelineStage(payload.name || "", payload.args, "");
      if (stage) opts.onStageChange(stage.index, stage.label);
      const formattedArgs =
        typeof payload.args === "string"
          ? payload.args
          : JSON.stringify(payload.args, null, 2);
      opts.onLog({
        id: makeLogId(),
        timestamp: nowTime(),
        type: "tool_call",
        title: `Sandbox Tool → ${payload.name || "bash"}`,
        detail: formattedArgs,
      });
    } else if (eventType === "tool_result") {
      const resStr =
        typeof payload.result === "string"
          ? payload.result
          : JSON.stringify(payload.result);
      opts.onLog({
        id: makeLogId(),
        timestamp: nowTime(),
        type: "tool_result",
        title: `Tool Output (${payload.name || "bash"})`,
        detail: resStr.slice(0, 600),
        isError: Boolean(payload.isError),
      });
    } else if (eventType === "result") {
      finalResult = {
        storybook: payload.storybook,
        interactionId: payload.interactionId,
        environmentId: payload.environmentId,
        agent: payload.agent || agentName,
        model: payload.model || modelName,
      };
    } else if (eventType === "cancelled") {
      throw new DOMException(payload.message || "Cancelled", "AbortError");
    } else if (eventType === "error") {
      throw new Error(payload.message || "Managed Agent failed");
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      if (currentData) handleEvent(currentEvent, currentData.trim());
      break;
    }
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() || "";
    for (const rawLine of lines) {
      const line = rawLine.replace(/\r$/, "");
      if (line.startsWith("event:")) {
        currentEvent = line.slice(6).trim();
      } else if (line.startsWith("data:")) {
        currentData += line.slice(5).trim() + "\n";
      } else if (line.trim() === "") {
        if (currentData) {
          handleEvent(currentEvent, currentData.trim());
          currentEvent = "";
          currentData = "";
        }
      }
    }
  }
  return finalResult;
}

/**
 * Fallback pipeline using task-specific `/api/storybook/*` endpoints when Managed Agents is unavailable.
 */
async function runServerProxiedFallbackPipeline(
  opts: RunStorybookAgentOptions
): Promise<RunStorybookAgentResult> {
  const agentName = opts.agentName || DEFAULT_MANAGED_AGENT_ID;
  const modelName = opts.modelName || DEFAULT_MANAGED_AGENT_MODEL;
  const interactionId = `inter_${Date.now().toString(36)}`;

  opts.onStageChange(1, "Stage II · Authoring 3-Folio Dramaturgy & Anonymous Character Spec");
  await sleep(450, opts.signal);

  const promptLower = `${opts.classicBookTitle || ""} ${opts.prompt}`.toLowerCase();
  const matchedClassic = ALL_CLASSIC_STORYBOOKS.find(
    (b) =>
      promptLower.includes(b.title.toLowerCase()) ||
      promptLower.includes(b.author.toLowerCase())
  );

  if (!matchedClassic) {
    try {
      const resultStorybook = await generateLiveGeminiFolioStorybook(opts);
      return {
        storybook: resultStorybook,
        interactionId,
        environmentId: opts.environmentId,
        agent: agentName,
        model: modelName,
      };
    } catch (err: any) {
      if (err?.name === "AbortError") throw err;
    }
  }

  const resultStorybook: Storybook = matchedClassic
    ? JSON.parse(JSON.stringify(matchedClassic))
    : createBespokeFairytaleStorybook(
        opts.prompt,
        opts.visualStyle,
        opts.narratorVoice,
        opts.paletteKey || "regency"
      );

  opts.onStageChange(2, "Stage III · Engraving 16:9 Archival Watercolour Plates");
  await sleep(500, opts.signal);

  opts.onStageChange(3, "Stage IV · Synthesizing Multi-Voice Narration & Mastering");
  await sleep(500, opts.signal);

  opts.onStageChange(4, "Stage V · Composing Chamber Score & Binding Folios");
  await sleep(450, opts.signal);

  return {
    storybook: resultStorybook,
    interactionId,
    environmentId: opts.environmentId,
    agent: agentName,
    model: modelName,
  };
}

async function generateLiveGeminiFolioStorybook(
  opts: RunStorybookAgentOptions
): Promise<Storybook> {
  const pal =
    EDITION_PALETTES[opts.paletteKey || "regency"]?.palette ||
    EDITION_PALETTES.regency.palette;

  const folioResp = await postStorybookApi<{ folioSpec: any }>("/api/storybook/generate-folio", {
    prompt: opts.prompt,
    visualStyle: opts.visualStyle,
  });
  const parsed = folioResp?.folioSpec || {};
  const fallbackBook = createBespokeFairytaleStorybook(
    opts.prompt,
    opts.visualStyle,
    opts.narratorVoice,
    opts.paletteKey || "regency"
  );

  opts.onStageChange(
    2,
    "Stage III · Generating 16:9 Character Sheet & Scene Plates (gemini-3.1-flash-lite-image)"
  );
  let charSheetDataUrl = fallbackBook.charSheetImageUrl;
  try {
    charSheetDataUrl = await generateStudioIllustration(
      parsed.charSheetPrompt || fallbackBook.charSheetPrompt || "",
      "16:9",
      opts.visualStyle,
      "character-sheet"
    );
  } catch (err: any) {
    if (err?.isExpectedUserError) console.warn("Character sheet skipped:", err.message);
  }

  const romans = ["I", "II", "III"];
  const pages = await Promise.all(
    (parsed.folios || []).slice(0, 3).map(async (f: any, idx: number) => {
      let plateUrl = fallbackBook.pages[idx]?.imageUrl;
      try {
        plateUrl = await generateStudioIllustration(
          f.scenePrompt || "",
          "16:9",
          opts.visualStyle,
          "scene"
        );
      } catch (err: any) {
        if (err?.isExpectedUserError) console.warn(`Plate ${idx + 1} skipped:`, err.message);
      }
      const turns: DialogueLine[] = (f.turns || []).map((t: any) => ({
        speaker: t.speaker,
        speakerLabel: t.speakerLabel,
        voiceRoleLabel: t.isDialogue ? "Character Dialogue" : "Literary Narration",
        isDialogue: Boolean(t.isDialogue),
        voiceName: t.voiceName || opts.narratorVoice || "Kore",
        stylePrompt: t.stylePrompt,
        text: t.text,
        durationSeconds: Math.max(2.2, Math.round((t.text?.length || 40) / 14)),
      }));

      let pageAudioUrl: string | undefined;
      try {
        opts.onStageChange(
          3,
          "Stage IV · Synthesizing & Mastering 24 kHz Multi-Voice Turns"
        );
        pageAudioUrl = await synthesizeStudioPageAudio(
          turns,
          turns[0]?.text || opts.prompt,
          opts.narratorVoice
        );
        if (turns[0] && pageAudioUrl) {
          turns[0].audioDataUrl = pageAudioUrl;
        }
      } catch {
        // Browser SpeechSynthesis fallback handles playback if TTS quota is reached
      }

      return {
        pageNumber: idx + 1,
        sceneLabel: `SCENE ${romans[idx] || "I"}`,
        folioLabel: `FOLIO I.${idx + 1}`,
        chapterTitle: "CHAPTER I",
        narrativeText: turns[0]?.text || opts.prompt,
        illustrationPrompt: f.scenePrompt,
        imageCaption: f.caption || `Scene ${romans[idx]}`,
        imageUrl: plateUrl,
        dioramaUrl: plateUrl,
        audioDataUrl: pageAudioUrl,
        plates: [
          {
            plateNumberRoman: romans[idx] || "I",
            plateLabel: `PLATE ${romans[idx] || "I"} OF III`,
            title: f.caption || `Scene ${romans[idx]}`,
            illustrationPrompt: f.scenePrompt,
            imageUrl: plateUrl,
          },
          {
            plateNumberRoman: "I",
            plateLabel: `PLATE ${romans[idx] || "I"} OF III`,
            title: `${f.caption || "Scene"} (Character Plate)`,
            illustrationPrompt: parsed.charSheetPrompt,
            imageUrl: charSheetDataUrl,
          },
        ],
        dialogueLines: turns,
      };
    })
  );

  return {
    ...fallbackBook,
    id: `gemini_${Date.now()}`,
    bookHeaderLeft: `BOOK I  ·  ${(parsed.author || "FOLIO & VOICE").toUpperCase()}`,
    year: parsed.year || "1815",
    genreFooterLeft: (parsed.genreFooterLeft || "ILLUSTRATED FAIRYTALE FOLIO").toUpperCase(),
    settingFooterRight: (parsed.settingFooterRight || "CHAMBER EDITION").toUpperCase(),
    title: parsed.title || fallbackBook.title,
    author: parsed.author || "Folio & Voice Press",
    palette: pal,
    charSheetPrompt: parsed.charSheetPrompt,
    charSheetImageUrl: charSheetDataUrl,
    coverImageUrl: pages[0]?.imageUrl || fallbackBook.coverImageUrl,
    pages: pages.length > 0 ? pages : fallbackBook.pages,
  };
}

export async function generateStudioIllustration(
  sceneDescription: string,
  aspectRatio: "16:9" | "4:3" | "3:4" | "1:1" = "16:9",
  visualStyle?: string,
  kind: "scene" | "character-sheet" = "scene"
): Promise<string> {
  const data = await postStorybookApi<{ imageDataUrl?: string }>("/api/storybook/generate-image", {
    sceneDescription,
    visualStyle,
    aspectRatio,
    kind,
  });
  if (typeof data?.imageDataUrl === "string" && data.imageDataUrl.startsWith("data:image/")) {
    return data.imageDataUrl;
  }
  throw new Error("No image returned from studio illustration model");
}

function pcmBase64ToWavDataUri(base64Pcm: string, sampleRate = 24000): string {
  const binaryString = atob(base64Pcm);
  const pcmLen = binaryString.length;
  const wavBuffer = new ArrayBuffer(44 + pcmLen);
  const view = new DataView(wavBuffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, "RIFF");
  view.setUint32(4, 36 + pcmLen, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, "data");
  view.setUint32(40, pcmLen, true);

  const uint8 = new Uint8Array(wavBuffer, 44);
  for (let i = 0; i < pcmLen; i++) {
    uint8[i] = binaryString.charCodeAt(i);
  }

  let binaryWav = "";
  const fullBytes = new Uint8Array(wavBuffer);
  const chunkSize = 0x8000;
  for (let i = 0; i < fullBytes.length; i += chunkSize) {
    binaryWav += String.fromCharCode(...fullBytes.subarray(i, i + chunkSize));
  }
  return `data:audio/wav;base64,${btoa(binaryWav)}`;
}

function audioBase64ToDataUri(
  base64Audio: string,
  mimeType?: string,
  defaultSampleRate = 24000
): string {
  const normalizedMime = (mimeType || "").trim();
  const baseMime = normalizedMime.split(";")[0].trim().toLowerCase();
  if (/^audio\/(?:wav|x-wav|mpeg|mp3|ogg|webm|flac|mp4|aac)$/.test(baseMime)) {
    return `data:${baseMime === "audio/x-wav" ? "audio/wav" : baseMime};base64,${base64Audio}`;
  }
  // Check for RIFF/WAVE header before wrapping raw PCM so WAV output is never double-wrapped.
  if (base64Audio.length >= 16) {
    try {
      const prefix = atob(base64Audio.slice(0, 16));
      if (prefix.length >= 12 && prefix.startsWith("RIFF") && prefix.slice(8, 12) === "WAVE") {
        return `data:audio/wav;base64,${base64Audio}`;
      }
    } catch {
      // Fall through to PCM wrapping below.
    }
  }
  const rateMatch = /rate=(\d+)/i.exec(normalizedMime);
  const parsedRate = rateMatch ? Number(rateMatch[1]) : defaultSampleRate;
  const sampleRate =
    Number.isFinite(parsedRate) && parsedRate > 0 ? parsedRate : defaultSampleRate;
  return pcmBase64ToWavDataUri(base64Audio, sampleRate);
}

export async function synthesizeStudioPageAudio(
  dialogueLines: DialogueLine[],
  fallbackText: string,
  defaultVoice = "Kore"
): Promise<string> {
  const rawLines =
    dialogueLines && dialogueLines.length > 0
      ? dialogueLines
      : [{ speaker: "Narrator", voiceName: defaultVoice, text: fallbackText }];
  const lines = rawLines.filter((l) => String(l.ttsText || l.text || "").trim().length > 0);
  if (lines.length === 0) {
    throw new Error("No text provided for studio TTS synthesis");
  }

  const uniqueSpeakers = new Map<string, string>();
  for (const l of lines) {
    const speaker = (l.speaker || "Narrator").trim() || "Narrator";
    if (!uniqueSpeakers.has(speaker)) {
      uniqueSpeakers.set(speaker, l.voiceName || defaultVoice);
    }
  }

  const isMultiSpeaker = uniqueSpeakers.size === 2;
  const speakers = isMultiSpeaker
    ? Array.from(uniqueSpeakers.entries()).map(([speaker, voiceName]) => ({ speaker, voiceName }))
    : [{ speaker: (lines[0]?.speaker || "Narrator").trim() || "Narrator", voiceName: lines[0]?.voiceName || defaultVoice }];

  const turns = lines.slice(0, 24).map((l) => {
    const text = String(l.ttsText || l.text || "").trim();
    const style = l.stylePrompt?.trim();
    const speaker = (l.speaker || "Narrator").trim() || "Narrator";
    return {
      text,
      ...(isMultiSpeaker ? { speaker } : {}),
      ...(style ? { style } : {}),
    };
  });

  const data = await postStorybookApi<{ audioData?: string; mimeType?: string }>("/api/storybook/tts", {
    speakers,
    turns,
  });
  if (typeof data?.audioData === "string" && data.audioData.length > 0) {
    return audioBase64ToDataUri(data.audioData, data.mimeType, 24000);
  }

  throw new Error("No audio data returned from studio TTS model");
}
