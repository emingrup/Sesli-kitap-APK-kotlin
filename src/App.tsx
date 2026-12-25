import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ALL_CLASSIC_STORYBOOKS,
  EDITION_PALETTES,
  FAIRYTALE_COMMISSION_PROMPTS,
  INITIAL_SHOWCASE_STORYBOOK,
  TURKISH_SAMPLE_STORYBOOK,
  VISUAL_STYLE_PRESETS,
} from "./data/presets";
import { parseBookFileToStorybook } from "./services/epubParser";
import {
  AGENTS_MD_CONTENT,
  DEFAULT_MANAGED_AGENT_ID,
  DEFAULT_MANAGED_AGENT_MODEL,
  GEMINI_API_CLI_INSTALL_CMD,
} from "./services/inlineAgentBundle";
import {
  deleteEpubBookOffline,
  loadOfflineProgress,
  loadSavedEpubBooks,
  saveEpubBookOffline,
  saveOfflineProgress,
} from "./services/offlineBookStore";
import {
  EMBEDDED_NARRATORS,
  getAvailableSystemVoices,
  getEmbeddedNarrator,
  getTurkishSystemVoices,
  offlineChamberAudio,
  offlineSpeechController,
} from "./services/offlineNarratorEngine";
import {
  generateStudioIllustration,
  runManagedAgentStorybook,
} from "./services/storybookAgentService";
import { AgentLogEntry, Storybook, StorybookPalette } from "./types";

const ROMAN_NUMERALS = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];

const PIPELINE_STAGES = [
  {
    index: 0,
    code: "AŞAMA I · SANDBOX & GEMINI-API-CLI",
    title: "Yönetilen ajan çalışma alanı hazırlanıyor.",
  },
  {
    index: 1,
    code: "AŞAMA II · DRAMATURJİ & FOLYO METNİ",
    title: "Eser üç dengeli okuma folyosuna ve karakter seslerine ayrılıyor.",
  },
  {
    index: 2,
    code: "AŞAMA III · ARŞİV LEVHALAR",
    title: "Krem arşiv kâğıdı (#F6F2EA) üzerine 16:9 illüstrasyonlar işleniyor.",
  },
  {
    index: 3,
    code: "AŞAMA IV · ÇOKLU SESLENDİRME",
    title: "Anlatıcı ve diyalog turları 24 kHz kalitesinde seslendiriliyor.",
  },
  {
    index: 4,
    code: "AŞAMA V · ODA MÜZİĞİ & CİLTLEME",
    title: "Oda müziği ekleniyor ve açık kitap sayfaları ciltleniyor.",
  },
];

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

function getMasterAudioEl(): HTMLAudioElement | null {
  if (typeof window === "undefined" || typeof Audio === "undefined") return null;
  const w = window as any;
  if (!w.__folioMasterAudioEl) {
    const el = new Audio();
    el.preload = "auto";
    w.__folioMasterAudioEl = el;
  }
  return w.__folioMasterAudioEl;
}

function ensureBookTimeline(book: Storybook): Storybook {
  const firstTurn = book.pages?.[0]?.dialogueLines?.[0];
  if (typeof firstTurn?.startSec === "number" && typeof firstTurn?.endSec === "number") {
    return book;
  }

  const titleEnd = book.titleCardEndSec ?? 1.8;
  let cursor = titleEnd + 0.8;

  const pages = (book.pages || []).map((page, pIdx) => {
    const folioStart = pIdx === 0 ? titleEnd : cursor;
    if (pIdx > 0) cursor += 0.6;
    const lines = (page.dialogueLines || []).map((line) => {
      const dur = Math.max(
        1.5,
        Number(line.durationSeconds || Math.max(2.2, (line.text || "").length / 13.5))
      );
      const startSec = Number(cursor.toFixed(3));
      const endSec = Number((cursor + dur).toFixed(3));
      cursor = endSec + (line.isDialogue ? 0.32 : 0.42);
      return {
        ...line,
        durationSeconds: dur,
        startSec,
        endSec,
      };
    });
    const folioEnd = Number((cursor + 0.35).toFixed(3));
    cursor = folioEnd;
    return {
      ...page,
      sceneIdx: typeof page.sceneIdx === "number" ? page.sceneIdx : pIdx,
      startSec: Number(folioStart.toFixed(3)),
      endSec: folioEnd,
      dialogueLines: lines,
    };
  });

  const totalDurationSeconds = Number(
    Math.max(book.totalDurationSeconds || 0, cursor + 0.8).toFixed(2)
  );
  return {
    ...book,
    titleCardEndSec: titleEnd,
    totalDurationSeconds,
    pages,
  };
}

function formatTimecode(sec: number): string {
  const s = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? "0" : ""}${rem}`;
}

export default function App() {
  // Primary views: "cover" (EPUB & Library Spread), "crafting", "reader"
  const [viewMode, setViewMode] = useState<"cover" | "crafting" | "reader">("cover");
  const [isPageTurning, setIsPageTurning] = useState<boolean>(false);
  const [isRightFolioFading, setIsRightFolioFading] = useState<boolean>(false);
  const [isDioramaUnfolding, setIsDioramaUnfolding] = useState<boolean>(false);
  const [showOpeningTitleCard, setShowOpeningTitleCard] = useState<boolean>(false);

  // Modals
  const [showChaptersModal, setShowChaptersModal] = useState<boolean>(false);
  const [showCommissionModal, setShowCommissionModal] = useState<boolean>(false);
  const [showAgentSpecModal, setShowAgentSpecModal] = useState<boolean>(false);
  const [showIOSInstallGuide, setShowIOSInstallGuide] = useState<boolean>(false);

  // Offline / PWA & Voice Detection State
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const [deferredInstallPrompt, setDeferredInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalledPwa, setIsInstalledPwa] = useState<boolean>(false);
  const [isIOSDevice, setIsIOSDevice] = useState<boolean>(false);
  const [trVoiceCount, setTrVoiceCount] = useState<number>(0);
  const [totalSystemVoices, setTotalSystemVoices] = useState<number>(0);

  // Books & EPUB Library
  const [epubBooks, setEpubBooks] = useState<Storybook[]>([]);
  const [sampleBooks] = useState<Storybook[]>(() => [
    ensureBookTimeline(TURKISH_SAMPLE_STORYBOOK),
    ...ALL_CLASSIC_STORYBOOKS.map(ensureBookTimeline),
  ]);
  const [libraryTab, setLibraryTab] = useState<"epub" | "samples">("epub");
  const [storybook, setStorybook] = useState<Storybook>(() =>
    ensureBookTimeline(TURKISH_SAMPLE_STORYBOOK)
  );
  const [currentPageIdx, setCurrentPageIdx] = useState<number>(0);
  const [activeLineIdx, setActiveLineIdx] = useState<number>(-1);
  const [playbackTimeSec, setPlaybackTimeSec] = useState<number>(0);
  const [manualPlateIdx, setManualPlateIdx] = useState<number | null>(null);

  // EPUB Import & Embedded Offline Narrator Preferences
  const epubInputRef = useRef<HTMLInputElement | null>(null);
  const [isDraggingEpub, setIsDraggingEpub] = useState<boolean>(false);
  const [isParsingEpub, setIsParsingEpub] = useState<boolean>(false);
  const [epubError, setEpubError] = useState<string | null>(null);

  const [selectedPaletteKey, setSelectedPaletteKey] = useState<string>("regency");
  const [narratorVoice, setNarratorVoice] = useState<string>("austen_narrator");
  const [speechRate, setSpeechRate] = useState<number>(1.0);
  const [multiVoiceDialogue, setMultiVoiceDialogue] = useState<boolean>(true);
  const [preferOfflineEngine, setPreferOfflineEngine] = useState<boolean>(false);
  const [isMusicEnabled, setIsMusicEnabled] = useState<boolean>(false);
  const [previewingVoiceId, setPreviewingVoiceId] = useState<string | null>(null);

  // Audio Playback & Synthesis State
  const [isPlayingAudio, setIsPlayingAudio] = useState<boolean>(false);
  const [isRegeneratingPlate, setIsRegeneratingPlate] = useState<boolean>(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  // Optional Managed Agent Commission State
  const [commissionPrompt, setCommissionPrompt] = useState<string>(
    FAIRYTALE_COMMISSION_PROMPTS[0].prompt
  );
  const [visualStyle, setVisualStyle] = useState<string>(VISUAL_STYLE_PRESETS[0].value);
  const [agentName, setAgentName] = useState<string>(DEFAULT_MANAGED_AGENT_ID);
  const [modelName, setModelName] = useState<string>(DEFAULT_MANAGED_AGENT_MODEL);
  const [isRunningAgent, setIsRunningAgent] = useState<boolean>(false);
  const [activeStageIdx, setActiveStageIdx] = useState<number>(0);
  const [activeStageLabel, setActiveStageLabel] = useState<string>("Hazır");
  const [agentLogs, setAgentLogs] = useState<AgentLogEntry[]>([]);
  const [environmentId, setEnvironmentId] = useState<string | undefined>(undefined);
  const [interactionId, setInteractionId] = useState<string | undefined>(undefined);
  const [agentError, setAgentError] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Refs for synchronous audio callbacks & timeline loop
  const isPlayingRef = useRef<boolean>(false);
  const storybookRef = useRef<Storybook>(storybook);
  const currentPageIdxRef = useRef<number>(0);
  const activeLineIdxRef = useRef<number>(-1);
  const narratorVoiceRef = useRef<string>(narratorVoice);
  const speechRateRef = useRef<number>(speechRate);
  const multiVoiceRef = useRef<boolean>(multiVoiceDialogue);
  const preferOfflineRef = useRef<boolean>(preferOfflineEngine);
  const virtualClockRef = useRef<number>(0);
  const lastWallClockMsRef = useRef<number>(0);
  const showOpeningTitleCardRef = useRef<boolean>(false);

  isPlayingRef.current = isPlayingAudio;
  storybookRef.current = storybook;
  currentPageIdxRef.current = currentPageIdx;
  activeLineIdxRef.current = activeLineIdx;
  narratorVoiceRef.current = narratorVoice;
  speechRateRef.current = speechRate;
  multiVoiceRef.current = multiVoiceDialogue;
  preferOfflineRef.current = preferOfflineEngine;
  showOpeningTitleCardRef.current = showOpeningTitleCard;

  // Load saved EPUB books from IndexedDB + detect offline status & OS Turkish voices
  useEffect(() => {
    loadSavedEpubBooks().then((saved) => {
      setEpubBooks(saved.map(ensureBookTimeline));
      if (saved.length > 0) {
        setLibraryTab("epub");
      } else {
        setLibraryTab("samples");
      }
    });

    const refreshVoices = () => {
      const all = getAvailableSystemVoices();
      const tr = getTurkishSystemVoices();
      setTotalSystemVoices(all.length);
      setTrVoiceCount(tr.length);
    };
    refreshVoices();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.onvoiceschanged = refreshVoices;
    }

    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as any).standalone === true;
    setIsInstalledPwa(standalone);
    setIsIOSDevice(/iphone|ipad|ipod/.test(window.navigator.userAgent.toLowerCase()));

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setIsInstalledPwa(true);
      setDeferredInstallPrompt(null);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.onvoiceschanged = null;
      }
    };
  }, []);

  // Active Palette CSS Variables
  const activePalette: StorybookPalette =
    viewMode === "cover"
      ? EDITION_PALETTES[selectedPaletteKey]?.palette || EDITION_PALETTES.regency.palette
      : storybook.palette || EDITION_PALETTES.regency.palette;

  const paletteCssVars = {
    "--folio-paper": activePalette.paper,
    "--folio-card": activePalette.card,
    "--folio-ink": activePalette.ink,
    "--folio-muted": activePalette.muted,
    "--folio-accent": activePalette.accent,
    "--folio-rule": activePalette.rule,
  } as React.CSSProperties;

  const currentPage = storybook.pages[currentPageIdx] || storybook.pages[0];
  const dialogueLines = currentPage?.dialogueLines || [];
  const resolvedActiveLineIdx =
    activeLineIdx >= 0 && activeLineIdx < dialogueLines.length
      ? activeLineIdx
      : activeLineIdx >= 999 && dialogueLines.length > 0
      ? dialogueLines.length - 1
      : 0;
  const activeLine = dialogueLines[resolvedActiveLineIdx] || dialogueLines[0];

  const activeNarratorProfile = useMemo(() => {
    const lineVoice =
      activeLineIdx >= 0 && activeLineIdx < dialogueLines.length && multiVoiceDialogue
        ? activeLine?.voiceName
        : undefined;
    return getEmbeddedNarrator(lineVoice || narratorVoice);
  }, [activeLineIdx, dialogueLines.length, multiVoiceDialogue, activeLine, narratorVoice]);

  const totalScenesRoman =
    ROMAN_NUMERALS[Math.max(0, storybook.pages.length - 1)] || String(storybook.pages.length);
  const currentSceneIdx =
    typeof currentPage?.sceneIdx === "number" ? currentPage.sceneIdx : currentPageIdx;
  const currentSceneRoman = ROMAN_NUMERALS[currentSceneIdx] || String(currentSceneIdx + 1);

  const plates =
    currentPage?.plates && currentPage.plates.length > 0
      ? currentPage.plates
      : [
          {
            plateNumberRoman: currentSceneRoman,
            plateLabel: `BÖLÜM ${currentSceneRoman}`,
            title: currentPage?.imageCaption || storybook.title,
            illustrationPrompt:
              currentPage?.illustrationPrompt || storybook.coverImagePrompt,
            imageUrl:
              currentPage?.dioramaUrl ||
              currentPage?.imageUrl ||
              storybook.coverImageUrl,
          },
        ];

  const resolvedPlateIdx =
    manualPlateIdx !== null
      ? Math.min(manualPlateIdx, plates.length - 1)
      : Math.min(activeLine?.plateIndex ?? 0, plates.length - 1);
  const currentPlate = plates[resolvedPlateIdx] || plates[0];

  const canonicalPlateLabel =
    currentPlate?.plateLabel || `LEVHA ${currentSceneRoman} / ${totalScenesRoman}`;

  // Group EPUB/book pages into Chapters for the Table of Contents / Chapter Drawer
  const chapterList = useMemo(() => {
    const chapters: Array<{
      chapterIndex: number;
      title: string;
      firstPageIdx: number;
      folioCount: number;
    }> = [];
    const byKey = new Map<string, number>();

    (storybook.pages || []).forEach((p, idx) => {
      const chIdx = typeof p.chapterIndex === "number" ? p.chapterIndex : p.sceneIdx ?? idx;
      const chTitle = p.imageCaption || p.chapterTitle || `Bölüm ${chIdx + 1}`;
      const key = `${chIdx}::${chTitle}`;
      const existing = byKey.get(key);
      if (existing === undefined) {
        byKey.set(key, chapters.length);
        chapters.push({
          chapterIndex: chIdx,
          title: chTitle,
          firstPageIdx: idx,
          folioCount: 1,
        });
      } else {
        chapters[existing].folioCount++;
      }
    });
    return chapters;
  }, [storybook]);

  // Continuous reading progress across entire book (by page + line for EPUBs, or timecode for mastered audio)
  const useMasterMp4Track = Boolean(
    storybook.masterAudioUrl && !storybook.isEpub && !preferOfflineEngine
  );
  const titleEndSec = storybook.titleCardEndSec ?? 1.8;
  const totalDurSec = storybook.totalDurationSeconds || 100;
  const pageProgress =
    storybook.pages.length > 0
      ? (currentPageIdx +
          (dialogueLines.length > 0 && activeLineIdx >= 0
            ? Math.min(1, (resolvedActiveLineIdx + 1) / dialogueLines.length)
            : 0)) /
        storybook.pages.length
      : 0;
  const chapterProgress = useMasterMp4Track
    ? Math.max(
        0,
        Math.min(1, (playbackTimeSec - titleEndSec) / Math.max(1, totalDurSec - titleEndSec))
      )
    : Math.max(0, Math.min(1, pageProgress));

  // Toggle offline ambient chamber pad when music is enabled during playback
  useEffect(() => {
    if (isPlayingAudio && isMusicEnabled && viewMode === "reader" && !useMasterMp4Track) {
      offlineChamberAudio.startChamberPad(0.045);
    } else {
      offlineChamberAudio.stopChamberPad();
    }
  }, [isPlayingAudio, isMusicEnabled, viewMode, useMasterMp4Track]);

  // Stop all playback cleanly
  const stopAllPlayback = () => {
    offlineSpeechController.stop();
    offlineChamberAudio.stopChamberPad();
    const masterEl = getMasterAudioEl();
    if (masterEl) {
      masterEl.pause();
    }
    setPreviewingVoiceId(null);
    setIsPlayingAudio(false);
    isPlayingRef.current = false;
  };

  useEffect(() => {
    return () => {
      stopAllPlayback();
    };
  }, []);

  // Persist reading position locally whenever page or line changes in reader
  useEffect(() => {
    if (viewMode === "reader" && storybook?.id) {
      saveOfflineProgress(
        storybook.id,
        currentPageIdx,
        Math.max(0, activeLineIdx),
        narratorVoice
      );
    }
  }, [viewMode, storybook?.id, currentPageIdx, activeLineIdx, narratorVoice]);

  /**
   * Event-driven Offline Embedded Narrator turn speaker.
   * Speaks line `lineIdx` on `pageIdx`, highlights it in 100% ink, and automatically
   * turns to the next line / next folio / next chapter on completion.
   */
  const speakOfflineTurnAt = async (
    book: Storybook,
    pageIdx: number,
    lineIdx: number,
    overrideNarratorId?: string,
    overrideRate?: number
  ) => {
    const pages = book.pages || [];
    const page = pages[pageIdx];
    if (!page) {
      stopAllPlayback();
      return;
    }

    const lines = page.dialogueLines || [];
    if (lineIdx >= lines.length) {
      // Advance to next folio or finish book
      if (pageIdx + 1 < pages.length) {
        const nextPageIdx = pageIdx + 1;
        const prevScene = page.sceneIdx ?? pageIdx;
        const nextScene = pages[nextPageIdx]?.sceneIdx ?? nextPageIdx;
        if (prevScene === nextScene) {
          setIsRightFolioFading(true);
          setTimeout(() => setIsRightFolioFading(false), 450);
        } else {
          setIsPageTurning(true);
          setIsDioramaUnfolding(true);
          setTimeout(() => setIsPageTurning(false), 650);
          setTimeout(() => setIsDioramaUnfolding(false), 1200);
        }
        currentPageIdxRef.current = nextPageIdx;
        setCurrentPageIdx(nextPageIdx);
        setManualPlateIdx(null);
        speakOfflineTurnAt(book, nextPageIdx, 0, overrideNarratorId, overrideRate);
      } else {
        activeLineIdxRef.current = 999;
        setActiveLineIdx(999);
        stopAllPlayback();
        setStatusNote("Kitabın sonuna ulaşıldı.");
        setTimeout(() => setStatusNote(null), 3500);
      }
      return;
    }

    const targetLine = lines[lineIdx];
    activeLineIdxRef.current = lineIdx;
    setActiveLineIdx(lineIdx);
    setShowOpeningTitleCard(false);
    showOpeningTitleCardRef.current = false;

    const chosenNarratorId =
      multiVoiceRef.current && targetLine.isDialogue && targetLine.voiceName
        ? targetLine.voiceName
        : overrideNarratorId || narratorVoiceRef.current;

    offlineSpeechController.speakTurn({
      text: targetLine.ttsText || targetLine.text,
      narratorId: chosenNarratorId,
      speedMultiplier: overrideRate ?? speechRateRef.current,
      onFallbackMode: (msg) => {
        setStatusNote(msg);
      },
      onEnd: () => {
        if (!isPlayingRef.current) return;
        speakOfflineTurnAt(
          storybookRef.current,
          currentPageIdxRef.current,
          lineIdx + 1,
          overrideNarratorId,
          overrideRate
        );
      },
    });
  };

  // Start book narration (Required exported symbol check in test/storybook.test.mjs)
  const startBookNarration = (
    targetBook: Storybook,
    startAtSec: number = 0,
    withOpeningTitleCard: boolean = false,
    startPageIdx: number = 0,
    startLineIdx: number = 0
  ) => {
    const normalized = ensureBookTimeline(targetBook);
    stopAllPlayback();

    const masterEl = getMasterAudioEl();
    const shouldUseMasterMp4 = Boolean(
      normalized.masterAudioUrl && !normalized.isEpub && !preferOfflineRef.current
    );

    setIsPlayingAudio(true);
    isPlayingRef.current = true;

    if (shouldUseMasterMp4 && masterEl && normalized.masterAudioUrl) {
      virtualClockRef.current = startAtSec;
      lastWallClockMsRef.current = performance.now();
      setPlaybackTimeSec(startAtSec);
      const shouldShowTitle = withOpeningTitleCard && startAtSec < 1.5;
      setShowOpeningTitleCard(shouldShowTitle);
      showOpeningTitleCardRef.current = shouldShowTitle;

      masterEl.src = normalized.masterAudioUrl;
      masterEl.setAttribute("data-book-src", normalized.masterAudioUrl);
      try {
        masterEl.currentTime = startAtSec;
      } catch {}
      masterEl.volume = 1.0;
      masterEl.play().catch((err) => {
        console.warn("Master MP4 audio play failed, falling back to offline speech:", err);
        masterEl.pause();
        setShowOpeningTitleCard(false);
        showOpeningTitleCardRef.current = false;
        currentPageIdxRef.current = startPageIdx;
        setCurrentPageIdx(startPageIdx);
        speakOfflineTurnAt(normalized, startPageIdx, startLineIdx);
      });
      return;
    }

    // Embedded Offline Narrator Mode (Turkish EPUBs + offline reading)
    setShowOpeningTitleCard(false);
    showOpeningTitleCardRef.current = false;
    currentPageIdxRef.current = startPageIdx;
    setCurrentPageIdx(startPageIdx);
    speakOfflineTurnAt(normalized, startPageIdx, startLineIdx);
  };

  // Timeline loop ONLY for mastered online MP4 classic tracks
  useEffect(() => {
    if (!isPlayingAudio || viewMode !== "reader" || !useMasterMp4Track) return;

    lastWallClockMsRef.current = performance.now();
    const intervalId = setInterval(() => {
      const nowMs = performance.now();
      const dtSec = Math.min(0.25, Math.max(0, (nowMs - lastWallClockMsRef.current) / 1000));
      lastWallClockMsRef.current = nowMs;

      const masterEl = getMasterAudioEl();
      let tSec = virtualClockRef.current;
      if (masterEl && !masterEl.paused && !masterEl.ended && Number.isFinite(masterEl.currentTime)) {
        tSec = masterEl.currentTime;
      } else {
        tSec += dtSec;
      }
      virtualClockRef.current = tSec;
      setPlaybackTimeSec(tSec);

      const pages = storybook.pages || [];
      let targetPageIdx = 0;
      for (let pIdx = 0; pIdx < pages.length; pIdx++) {
        if (tSec >= (pages[pIdx].startSec ?? 0)) targetPageIdx = pIdx;
        else break;
      }
      if (targetPageIdx !== currentPageIdxRef.current) {
        currentPageIdxRef.current = targetPageIdx;
        setCurrentPageIdx(targetPageIdx);
      }

      const fLines = pages[targetPageIdx]?.dialogueLines || [];
      let targetLineIdx = -1;
      if (fLines.length > 0 && tSec >= (fLines[0].startSec ?? 1.8)) {
        let kActive = 0;
        for (let k = 0; k < fLines.length; k++) {
          if (tSec >= (fLines[k].startSec ?? 0)) kActive = k;
          else break;
        }
        const curTurn = fLines[kActive];
        targetLineIdx =
          kActive === fLines.length - 1 && tSec >= (curTurn.endSec ?? 99999) ? 999 : kActive;
      }
      if (targetLineIdx !== activeLineIdxRef.current) {
        activeLineIdxRef.current = targetLineIdx;
        setActiveLineIdx(targetLineIdx);
      }

      if (tSec >= (storybook.totalDurationSeconds || 113)) {
        stopAllPlayback();
      }
    }, 80);

    return () => clearInterval(intervalId);
  }, [isPlayingAudio, viewMode, storybook, useMasterMp4Track]);

  // Seek directly to a specific folio & line
  const seekToFolioAndTurn = (pageIdx: number, lineIdx: number) => {
    const pages = storybook.pages || [];
    const safePageIdx = Math.max(0, Math.min(pageIdx, pages.length - 1));
    const targetPage = pages[safePageIdx];
    const lines = targetPage?.dialogueLines || [];
    const safeLineIdx = Math.max(0, Math.min(lineIdx, Math.max(0, lines.length - 1)));

    const prevSceneIdx = pages[currentPageIdx]?.sceneIdx ?? currentPageIdx;
    const nextSceneIdx = targetPage?.sceneIdx ?? safePageIdx;

    setShowOpeningTitleCard(false);
    showOpeningTitleCardRef.current = false;
    setManualPlateIdx(null);

    if (safePageIdx !== currentPageIdx) {
      if (prevSceneIdx === nextSceneIdx) {
        setIsRightFolioFading(true);
        setTimeout(() => setIsRightFolioFading(false), 450);
      } else {
        setIsPageTurning(true);
        setIsDioramaUnfolding(true);
        setTimeout(() => setIsPageTurning(false), 650);
        setTimeout(() => setIsDioramaUnfolding(false), 1200);
      }
    }

    currentPageIdxRef.current = safePageIdx;
    activeLineIdxRef.current = safeLineIdx;
    setCurrentPageIdx(safePageIdx);
    setActiveLineIdx(safeLineIdx);

    if (useMasterMp4Track) {
      const targetSec = lines[safeLineIdx]?.startSec ?? targetPage?.startSec ?? 2.6;
      virtualClockRef.current = targetSec;
      setPlaybackTimeSec(targetSec);
      const masterEl = getMasterAudioEl();
      if (masterEl && storybook.masterAudioUrl) {
        if (masterEl.getAttribute("data-book-src") !== storybook.masterAudioUrl) {
          masterEl.src = storybook.masterAudioUrl;
          masterEl.setAttribute("data-book-src", storybook.masterAudioUrl);
        }
        try {
          masterEl.currentTime = targetSec;
        } catch {}
        masterEl.play().catch(() => {});
      }
      setIsPlayingAudio(true);
      isPlayingRef.current = true;
    } else {
      offlineSpeechController.stop();
      setIsPlayingAudio(true);
      isPlayingRef.current = true;
      speakOfflineTurnAt(storybook, safePageIdx, safeLineIdx);
    }
  };

  // Open a book from library (resuming saved position if available)
  const handleOpenExistingBook = (book: Storybook, autoPlay: boolean = true) => {
    stopAllPlayback();
    const normalized = ensureBookTimeline(book);
    const saved = loadOfflineProgress(normalized.id);
    const resumePage =
      saved && saved.pageIdx < normalized.pages.length ? saved.pageIdx : 0;
    const resumeLines = normalized.pages[resumePage]?.dialogueLines || [];
    const resumeLine =
      saved && saved.lineIdx < resumeLines.length ? Math.max(0, saved.lineIdx) : 0;

    if (saved?.preferredNarrator || normalized.preferredNarrator) {
      const pref = getEmbeddedNarrator(
        saved?.preferredNarrator || normalized.preferredNarrator
      ).id;
      setNarratorVoice(pref);
      narratorVoiceRef.current = pref;
    }

    setStorybook(normalized);
    storybookRef.current = normalized;
    setCurrentPageIdx(resumePage);
    currentPageIdxRef.current = resumePage;
    setActiveLineIdx(autoPlay ? resumeLine : -1);
    activeLineIdxRef.current = autoPlay ? resumeLine : -1;
    setManualPlateIdx(null);
    setIsPageTurning(true);
    setViewMode("reader");
    setTimeout(() => setIsPageTurning(false), 650);

    if (autoPlay) {
      const resumeSec =
        resumePage > 0 ? (normalized.pages[resumePage]?.startSec ?? 0) : 0;
      startBookNarration(normalized, resumeSec, false, resumePage, resumeLine);
    }
  };

  // Handle EPUB / TXT file upload completely offline in browser
  const handleEpubFileSelected = async (file: File | null | undefined) => {
    if (!file) return;
    setEpubError(null);
    setIsParsingEpub(true);
    try {
      const parsedBook = await parseBookFileToStorybook(file, {
        narratorId: narratorVoice,
        paletteKey: selectedPaletteKey,
        multiVoiceDialogue,
      });
      const normalized = ensureBookTimeline(parsedBook);
      await saveEpubBookOffline(normalized);
      setEpubBooks((prev) => [normalized, ...prev.filter((b) => b.id !== normalized.id)]);
      setLibraryTab("epub");
      setStatusNote(
        `“${normalized.title}” (${normalized.chapterCount} bölüm) çevrimdışı kütüphaneye eklendi.`
      );
      setTimeout(() => setStatusNote(null), 4500);
      handleOpenExistingBook(normalized, true);
    } catch (err: any) {
      setEpubError(
        err?.message || "EPUB dosyası okunamadı. Lütfen geçerli bir .epub veya .txt dosyası seçin."
      );
    } finally {
      setIsParsingEpub(false);
    }
  };

  const handleDeleteEpubBook = async (e: React.MouseEvent, bookId: string) => {
    e.stopPropagation();
    await deleteEpubBookOffline(bookId);
    setEpubBooks((prev) => prev.filter((b) => b.id !== bookId));
  };

  const handleCloseBookToCover = () => {
    stopAllPlayback();
    setShowOpeningTitleCard(false);
    setShowChaptersModal(false);
    setIsPageTurning(true);
    setViewMode("cover");
    setTimeout(() => setIsPageTurning(false), 650);
  };

  const handleToggleNarration = () => {
    if (isPlayingAudio) {
      stopAllPlayback();
    } else {
      const resumePage = currentPageIdx;
      const resumeLine =
        activeLineIdx >= 0 && activeLineIdx < dialogueLines.length ? activeLineIdx : 0;
      if (useMasterMp4Track) {
        const resumeSec =
          playbackTimeSec >= totalDurSec - 1 ? 0 : playbackTimeSec;
        startBookNarration(storybook, resumeSec, false, resumePage, resumeLine);
      } else {
        setIsPlayingAudio(true);
        isPlayingRef.current = true;
        speakOfflineTurnAt(storybook, resumePage, resumeLine);
      }
    }
  };

  // Live Character / Narrator Switch inside Reader or Cover
  const handleSelectNarrator = (newVoiceId: string, preview: boolean = false) => {
    setNarratorVoice(newVoiceId);
    narratorVoiceRef.current = newVoiceId;

    if (preview) {
      setPreviewingVoiceId(newVoiceId);
      offlineSpeechController.previewCharacter(newVoiceId, speechRate, () =>
        setPreviewingVoiceId(null)
      );
      return;
    }

    if (viewMode === "reader" && isPlayingAudio && !useMasterMp4Track) {
      const lineToReplay =
        activeLineIdx >= 0 && activeLineIdx < dialogueLines.length ? activeLineIdx : 0;
      offlineSpeechController.stop();
      speakOfflineTurnAt(storybook, currentPageIdx, lineToReplay, newVoiceId, speechRate);
    }
  };

  const handleChangeSpeechRate = (newRate: number) => {
    setSpeechRate(newRate);
    speechRateRef.current = newRate;
    if (viewMode === "reader" && isPlayingAudio && !useMasterMp4Track) {
      const lineToReplay =
        activeLineIdx >= 0 && activeLineIdx < dialogueLines.length ? activeLineIdx : 0;
      offlineSpeechController.stop();
      speakOfflineTurnAt(storybook, currentPageIdx, lineToReplay, narratorVoice, newRate);
    }
  };

  const handleCyclePlate = () => {
    if (plates.length <= 1) return;
    setManualPlateIdx((resolvedPlateIdx + 1) % plates.length);
  };

  const handleRepaintCurrentPlate = async () => {
    if (!isOnline) {
      setStatusNote("Görsel işleme çevrimiçi bağlantı gerektirir.");
      setTimeout(() => setStatusNote(null), 3500);
      return;
    }
    setIsRegeneratingPlate(true);
    setStatusNote("Sayfa illüstrasyonu hazırlanıyor…");
    try {
      const newDataUrl = await generateStudioIllustration(
        currentPlate.illustrationPrompt,
        "16:9",
        storybook.visualStyle,
        "scene"
      );
      const updatedPages = storybook.pages.map((p, idx) => {
        if (idx !== currentPageIdx) return p;
        const updatedPlates = (p.plates || []).map((pl, pIdx) =>
          pIdx === resolvedPlateIdx ? { ...pl, imageUrl: newDataUrl } : pl
        );
        return { ...p, imageUrl: newDataUrl, plates: updatedPlates };
      });
      const updated = { ...storybook, pages: updatedPages };
      setStorybook(updated);
      if (updated.isEpub) await saveEpubBookOffline(updated);
      setStatusNote("İllüstrasyon güncellendi.");
      setTimeout(() => setStatusNote(null), 3500);
    } catch {
      setStatusNote("Canlı illüstrasyon için GEMINI_API_KEY gereklidir.");
      setTimeout(() => setStatusNote(null), 3500);
    } finally {
      setIsRegeneratingPlate(false);
    }
  };

  // Optional Managed Agent Fairytale Commission
  const handleCommissionStorybook = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setShowCommissionModal(false);
    stopAllPlayback();
    setAgentError(null);
    setAgentLogs([]);
    setActiveStageIdx(0);
    setActiveStageLabel("Çalışma alanı başlatılıyor");

    setIsPageTurning(true);
    setViewMode("crafting");
    setIsRunningAgent(true);
    setTimeout(() => setIsPageTurning(false), 650);

    const controller = new AbortController();
    abortControllerRef.current = controller;
    const sessionId = `session_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    try {
      const result = await runManagedAgentStorybook({
        prompt: commissionPrompt,
        paletteKey: selectedPaletteKey,
        visualStyle,
        pageCount: 3,
        narratorVoice: getEmbeddedNarrator(narratorVoice).voiceId,
        agentName,
        modelName,
        environmentId,
        previousInteractionId: interactionId,
        sessionId,
        signal: controller.signal,
        onLog: (entry) => setAgentLogs((prev) => [...prev, entry]),
        onStageChange: (stageIdx, stageLabel) => {
          setActiveStageIdx(stageIdx);
          setActiveStageLabel(stageLabel);
        },
        onCreated: (id, envId) => {
          setInteractionId(id);
          if (envId) setEnvironmentId(envId);
        },
      });

      const normalized = ensureBookTimeline(result.storybook);
      setIsRunningAgent(false);
      handleOpenExistingBook(normalized, true);
    } catch (err: any) {
      if (err?.name === "AbortError") {
        setIsRunningAgent(false);
        setViewMode("cover");
        return;
      }
      setAgentError(err?.message || "Ajan çalıştırılamadı");
      setIsRunningAgent(false);
    }
  };

  // Keyboard shortcuts in Reader mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        viewMode !== "reader" ||
        showChaptersModal ||
        showAgentSpecModal ||
        showCommissionModal
      ) {
        return;
      }
      if (
        document.activeElement?.tagName === "INPUT" ||
        document.activeElement?.tagName === "TEXTAREA" ||
        document.activeElement?.tagName === "SELECT"
      ) {
        return;
      }
      if (e.key === "ArrowDown" || e.key === "ArrowRight") {
        e.preventDefault();
        if (activeLineIdx < dialogueLines.length - 1) {
          seekToFolioAndTurn(currentPageIdx, Math.max(0, activeLineIdx + 1));
        } else if (currentPageIdx < storybook.pages.length - 1) {
          seekToFolioAndTurn(currentPageIdx + 1, 0);
        }
      } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
        e.preventDefault();
        if (activeLineIdx > 0 && activeLineIdx < 999) {
          seekToFolioAndTurn(currentPageIdx, activeLineIdx - 1);
        } else if (currentPageIdx > 0) {
          const prevLines = storybook.pages[currentPageIdx - 1]?.dialogueLines || [];
          seekToFolioAndTurn(currentPageIdx - 1, Math.max(0, prevLines.length - 1));
        }
      } else if (e.key === " ") {
        e.preventDefault();
        handleToggleNarration();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    viewMode,
    activeLineIdx,
    currentPageIdx,
    dialogueLines.length,
    storybook,
    isPlayingAudio,
    showChaptersModal,
    showAgentSpecModal,
    showCommissionModal,
  ]);

  const handleInstallPwa = async () => {
    if (deferredInstallPrompt) {
      await deferredInstallPrompt.prompt();
      const { outcome } = await deferredInstallPrompt.userChoice;
      if (outcome === "accepted") {
        setIsInstalledPwa(true);
        setDeferredInstallPrompt(null);
      }
    } else if (isIOSDevice) {
      setShowIOSInstallGuide(true);
    }
  };

  const formattedBookHeaderLeft = (
    storybook.bookHeaderLeft ||
    `${storybook.author.toUpperCase()}  ·  BÖLÜM ${storybook.roman || "I"}`
  ).replace(/\s*·\s*/g, "  ·  ");

  const latestLogs = agentLogs.slice(-6);
  const visibleLibraryBooks = libraryTab === "epub" ? epubBooks : sampleBooks;

  return (
    <div style={paletteCssVars} className="archival-paper-surface">
      {/* Hidden File Input for EPUB / TXT Selection */}
      <input
        ref={epubInputRef}
        type="file"
        accept=".epub,.txt,application/epub+zip"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          handleEpubFileSelected(f);
        }}
      />

      {/* ====================================================================
          GÖRÜNÜM 1: AÇIK KİTAP KÜTÜPHANE & EPUB SEÇİM SAYFASI (ANA SAYFA)
          ==================================================================== */}
      {viewMode === "cover" && (
        <div className="austen-spread-viewport">
          <div
            className={`austen-open-book ${isPageTurning ? "folio-page-turning" : ""}`}
          >
            {/* SOL SAYFA: BAŞLIK VE ÇEVRİMDIŞI KÜTÜPHANE */}
            <div className="austen-left-page">
              <div className="austen-running-bar">
                <span>SESLİ KİTAP  ·  TÜRKÇE EPUB STÜDYOSU</span>
                <span>{isOnline ? "ÇEVRİMİÇİ / HAZIR" : "ÇEVRİMDIŞI MOD"}</span>
              </div>

              <div className="folio-title-verso">
                <div className="folio-title-block">
                  <div
                    style={{
                      fontFamily: "var(--font-cinzel)",
                      fontSize: "14px",
                      letterSpacing: "0.153em",
                      color: "var(--folio-accent)",
                      textTransform: "uppercase",
                      marginBottom: "10px",
                    }}
                  >
                    ÇEVRİMDIŞI GÖMÜLÜ ANLATICILAR &amp; EPUB OKUYUCU
                  </div>

                  <h1
                    style={{
                      fontFamily: "var(--font-cormorant)",
                      fontSize: "clamp(42px, 3.6vw, 62px)",
                      fontWeight: 500,
                      color: "var(--folio-ink)",
                      margin: "0 0 10px 0",
                      lineHeight: 1.06,
                    }}
                  >
                    sesli kitap
                  </h1>

                  <div
                    style={{
                      fontFamily: "var(--font-cinzel)",
                      fontSize: "13.5px",
                      letterSpacing: "0.12em",
                      color: "var(--folio-muted)",
                      textTransform: "uppercase",
                    }}
                  >
                    16 UYGULAMA KARAKTERİ  ·  EPUB DOSYA SEÇİMİ  ·  TÜRKÇE SESLİ OKUMA
                  </div>

                  <div className="folio-diamond-rule">
                    <div className="folio-diamond-rule-line" />
                    <div className="folio-diamond-rule-gem" />
                    <div className="folio-diamond-rule-line" />
                  </div>

                  <div
                    style={{
                      fontFamily: "var(--font-garamond)",
                      fontStyle: "italic",
                      fontSize: "clamp(19px, 1.4vw, 24px)",
                      color: "var(--folio-ink)",
                    }}
                  >
                    İnternet olmadan da tüm kitaplarınızı Türkçe dinleyin
                  </div>
                </div>

                {/* Kütüphane Sekmeleri ve Kitap Listesi */}
                <div className="folio-contents-section">
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "baseline",
                      marginBottom: "12px",
                      gap: "12px",
                      flexWrap: "wrap",
                    }}
                  >
                    <div style={{ display: "flex", gap: "18px", alignItems: "baseline" }}>
                      <button
                        type="button"
                        onClick={() => setLibraryTab("epub")}
                        className="austen-turn-rubric"
                        style={{
                          background: "transparent",
                          border: "none",
                          padding: 0,
                          cursor: "pointer",
                          color:
                            libraryTab === "epub"
                              ? "var(--folio-accent)"
                              : "var(--folio-muted)",
                          borderBottom:
                            libraryTab === "epub"
                              ? "1px solid var(--folio-accent)"
                              : "1px solid transparent",
                        }}
                      >
                        EPUB KİTAPLARIM ({epubBooks.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setLibraryTab("samples")}
                        className="austen-turn-rubric"
                        style={{
                          background: "transparent",
                          border: "none",
                          padding: 0,
                          cursor: "pointer",
                          color:
                            libraryTab === "samples"
                              ? "var(--folio-accent)"
                              : "var(--folio-muted)",
                          borderBottom:
                            libraryTab === "samples"
                              ? "1px solid var(--folio-accent)"
                              : "1px solid transparent",
                        }}
                      >
                        HAZIR SEÇKİ ({sampleBooks.length})
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => epubInputRef.current?.click()}
                      className="epub-narrator-preview-btn"
                    >
                      + EPUB EKLE
                    </button>
                  </div>

                  <div className="folio-contents-list epub-library-scroll">
                    {visibleLibraryBooks.length === 0 ? (
                      <div
                        style={{
                          padding: "16px 4px",
                          fontStyle: "italic",
                          fontSize: "19px",
                          color: "var(--folio-muted)",
                        }}
                      >
                        Henüz eklenmiş bir EPUB kitabınız yok. Sağ sayfadan cihazınızdaki bir
                        “.epub” dosyasını seçerek hemen Türkçe sesli okumaya başlayabilirsiniz.
                      </div>
                    ) : (
                      visibleLibraryBooks.map((book, idx) => {
                        const savedPos = loadOfflineProgress(book.id);
                        const progressPct =
                          savedPos && book.pages.length > 0
                            ? Math.round(((savedPos.pageIdx + 1) / book.pages.length) * 100)
                            : 0;
                        return (
                          <div
                            key={book.id}
                            style={{
                              display: "flex",
                              alignItems: "baseline",
                              gap: "8px",
                            }}
                          >
                            <button
                              type="button"
                              onClick={() => handleOpenExistingBook(book, true)}
                              className="folio-contents-row"
                            >
                              <span className="folio-contents-roman">
                                {book.isEpub
                                  ? `${idx + 1}.`
                                  : book.roman || ROMAN_NUMERALS[idx] || "I"}
                              </span>
                              <span className="folio-contents-title">{book.title}</span>
                              <span className="folio-contents-leader" />
                              <span className="folio-contents-meta">
                                {book.author}
                                {progressPct > 0 ? ` · %${progressPct}` : ""}
                              </span>
                            </button>
                            {book.isEpub && (
                              <button
                                type="button"
                                onClick={(e) => handleDeleteEpubBook(e, book.id)}
                                title="Kitabı kütüphaneden kaldır"
                                className="austen-margin-link"
                                style={{ fontSize: "13px", padding: "2px 4px" }}
                              >
                                &times;
                              </button>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>

              <div className="austen-footer-bar">
                <span>
                  {trVoiceCount > 0
                    ? `YEREL TÜRKÇE SESLER (${trVoiceCount})`
                    : totalSystemVoices > 0
                    ? `GÖMÜLÜ TÜRKÇE PROSODİ (${totalSystemVoices} SES)`
                    : "GÖMÜLÜ ÇEVRİMDIŞI MOTOR"}
                </span>
                <span>İNDEXEDDB KALICI KÜTÜPHANE</span>
              </div>
            </div>

            {/* SAĞ SAYFA: EPUB DOSYA SEÇİMİ VE TÜM UYGULAMA KARAKTERLERİ */}
            <div className="austen-right-page">
              <div className="austen-running-bar">
                <span>EPUB KİTAP SEÇİMİ</span>
                <span>{EMBEDDED_NARRATORS.length} GÖMÜLÜ KARAKTER</span>
              </div>

              <div className="austen-speaker-band">
                <div>
                  <span
                    className="austen-speaker-name"
                    style={{ color: "var(--folio-accent)" }}
                  >
                    {getEmbeddedNarrator(narratorVoice).name.toUpperCase()}
                  </span>
                  <span className="austen-speaker-role">
                    {`  —  ${getEmbeddedNarrator(narratorVoice).shortDescTr}`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleSelectNarrator(narratorVoice, true)}
                  className="austen-margin-link"
                  style={{ fontSize: "11px" }}
                >
                  {previewingVoiceId === narratorVoice ? "OKUMA SÜRÜYOR…" : "SESİ DENE ▸"}
                </button>
              </div>

              <div
                style={{
                  flex: 1,
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  gap: "16px",
                  padding: "16px 0",
                }}
              >
                {/* 1. EPUB Dosya Seçim Alanı */}
                <div>
                  <div className="austen-turn-rubric" style={{ color: "var(--folio-accent)" }}>
                    1. EPUB KİTAP DOSYASI SEÇİN (ÇEVRİMDIŞI)
                  </div>
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => epubInputRef.current?.click()}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        epubInputRef.current?.click();
                      }
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDraggingEpub(true);
                    }}
                    onDragLeave={() => setIsDraggingEpub(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDraggingEpub(false);
                      const dropped = e.dataTransfer.files?.[0];
                      handleEpubFileSelected(dropped);
                    }}
                    className={`epub-dropzone ${isDraggingEpub ? "is-dragging" : ""}`}
                    style={{ marginTop: "6px" }}
                  >
                    <div
                      style={{
                        fontFamily: "var(--font-cormorant)",
                        fontSize: "24px",
                        fontWeight: 500,
                        color: "var(--folio-ink)",
                      }}
                    >
                      {isParsingEpub
                        ? "EPUB Bölümleri ve Kapağı İşleniyor…"
                        : "Cihazınızdan .epub Dosyası Seçin veya Buraya Sürükleyin"}
                    </div>
                    <div
                      style={{
                        fontFamily: "var(--font-garamond)",
                        fontStyle: "italic",
                        fontSize: "17px",
                        color: "var(--folio-muted)",
                        marginTop: "4px",
                      }}
                    >
                      Tamamen tarayıcıda çevrimdışı çözümlenir; bölümler, kapak ve kaldığınız yer
                      kaydedilir (.epub / .txt)
                    </div>
                  </div>
                  {epubError && (
                    <div
                      style={{
                        marginTop: "6px",
                        fontSize: "16px",
                        color: "#9E332B",
                        fontStyle: "italic",
                      }}
                    >
                      {epubError}
                    </div>
                  )}
                </div>

                {/* 2. Uygulamada Dinlenen Tüm Karakterler & Anlatıcılar */}
                <div>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "baseline",
                      marginBottom: "6px",
                    }}
                  >
                    <span
                      className="austen-turn-rubric"
                      style={{ color: "var(--folio-accent)" }}
                    >
                      2. UYGULAMA KARAKTERLERİ VE ANLATICILAR ({EMBEDDED_NARRATORS.length} SES)
                    </span>
                    <span
                      style={{
                        fontFamily: "var(--font-garamond)",
                        fontStyle: "italic",
                        fontSize: "15px",
                        color: "var(--folio-muted)",
                      }}
                    >
                      Kitaplardaki tüm karakterler · Dinlemek için DENE’ye basın
                    </span>
                  </div>

                  <div className="epub-narrator-grid">
                    {EMBEDDED_NARRATORS.map((voice) => {
                      const isSelected = narratorVoice === voice.id;
                      const isPreviewing = previewingVoiceId === voice.id;
                      return (
                        <div
                          key={voice.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => handleSelectNarrator(voice.id, false)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              handleSelectNarrator(voice.id, false);
                            }
                          }}
                          className={`epub-narrator-card ${isSelected ? "is-selected" : ""}`}
                        >
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "baseline",
                              gap: "6px",
                            }}
                          >
                            <span
                              style={{
                                fontFamily: "var(--font-cinzel)",
                                fontSize: "12.5px",
                                letterSpacing: "0.08em",
                                color: isSelected
                                  ? "var(--folio-accent)"
                                  : "var(--folio-ink)",
                                fontWeight: isSelected ? 600 : 500,
                              }}
                            >
                              {voice.name}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSelectNarrator(voice.id, true);
                              }}
                              className="epub-narrator-preview-btn"
                            >
                              {isPreviewing ? "ÇALIYOR" : "DENE"}
                            </button>
                          </div>
                          <div
                            style={{
                              fontFamily: "var(--font-garamond)",
                              fontStyle: "italic",
                              fontSize: "14.5px",
                              lineHeight: 1.25,
                              color: "var(--folio-muted)",
                            }}
                          >
                            {voice.bookTitleTr} · {voice.voiceId}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* 3. Okuma Ayarları */}
                <div
                  style={{
                    borderTop: "1px solid var(--folio-rule)",
                    paddingTop: "12px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "8px",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: "12px",
                      fontSize: "18px",
                    }}
                  >
                    <label style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <span style={{ fontStyle: "italic", color: "var(--folio-muted)" }}>
                        Okuma Hızı:
                      </span>
                      <input
                        type="range"
                        min={0.75}
                        max={1.5}
                        step={0.05}
                        value={speechRate}
                        onChange={(e) => handleChangeSpeechRate(Number(e.target.value))}
                        className="epub-range-input"
                      />
                      <span
                        style={{
                          fontFamily: "var(--font-mono)",
                          fontSize: "13px",
                          color: "var(--folio-accent)",
                          minWidth: "42px",
                        }}
                      >
                        {speechRate.toFixed(2)}×
                      </span>
                    </label>

                    <label
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "6px",
                        cursor: "pointer",
                        fontStyle: "italic",
                        color: "var(--folio-ink)",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={multiVoiceDialogue}
                        onChange={(e) => setMultiVoiceDialogue(e.target.checked)}
                        className="epub-range-input"
                      />
                      Diyaloglarda Çoklu Anlatıcı
                    </label>

                    <label
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "6px",
                        cursor: "pointer",
                        fontStyle: "italic",
                        color: "var(--folio-ink)",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={isMusicEnabled}
                        onChange={(e) => setIsMusicEnabled(e.target.checked)}
                        className="epub-range-input"
                      />
                      Oda Müziği (Çevrimdışı)
                    </label>
                  </div>

                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "baseline",
                      flexWrap: "wrap",
                      gap: "12px",
                    }}
                  >
                    <span
                      style={{
                        fontStyle: "italic",
                        fontSize: "17px",
                        color: "var(--folio-muted)",
                      }}
                    >
                      Baskı Teması:{" "}
                      <select
                        aria-label="Baskı teması"
                        value={selectedPaletteKey}
                        onChange={(e) => setSelectedPaletteKey(e.target.value)}
                        className="folio-inline-select"
                      >
                        {Object.entries(EDITION_PALETTES).map(([key, info]) => (
                          <option key={key} value={key}>
                            {info.label}
                          </option>
                        ))}
                      </select>
                    </span>

                    <button
                      type="button"
                      onClick={() => handleOpenExistingBook(TURKISH_SAMPLE_STORYBOOK, true)}
                      className="folio-commission-link"
                    >
                      TÜRKÇE ÖRNEK KİTABI DİNLE &nbsp;&rarr;
                    </button>
                  </div>
                </div>
              </div>

              <div className="austen-footer-bar">
                <div
                  className="austen-progress-filament"
                  style={{ width: "100%" }}
                />
                <span>ÇEVRİMDIŞI SESLİ OKUMA HAZIR</span>
                <span>SESLİ KİTAP</span>
              </div>
            </div>
          </div>

          {/* Alt Kenar Çubuğu */}
          <div className="austen-margin-bar">
            <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
              {!isInstalledPwa && (deferredInstallPrompt || isIOSDevice) && (
                <>
                  <button
                    type="button"
                    onClick={handleInstallPwa}
                    className="austen-margin-link is-active"
                  >
                    UYGULAMAYI CİHAZA YÜKLE (ÇEVRİMDIŞI)
                  </button>
                  <span>·</span>
                </>
              )}
              <button
                type="button"
                onClick={() => setShowCommissionModal(true)}
                className="austen-margin-link"
              >
                YAPAY ZEKA İLE YENİ MASAL OLUŞTUR
              </button>
              <span>·</span>
              <button
                type="button"
                onClick={() => setShowAgentSpecModal(true)}
                className="austen-margin-link"
              >
                KÜNYE &amp; SİSTEM
              </button>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
              {statusNote && (
                <span
                  style={{
                    fontFamily: "var(--font-garamond)",
                    fontStyle: "italic",
                    textTransform: "none",
                    letterSpacing: "normal",
                    fontSize: "14px",
                    color: "var(--folio-accent)",
                  }}
                >
                  {statusNote}
                </span>
              )}
              <button
                type="button"
                onClick={() => epubInputRef.current?.click()}
                className="austen-margin-link is-active"
              >
                EPUB DOSYASI SEÇ &rarr;
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          GÖRÜNÜM 2: YAPAY ZEKA MASAL HAZIRLAMA SAYFASI (OPSİYONEL)
          ==================================================================== */}
      {viewMode === "crafting" && (
        <div className="austen-spread-viewport">
          <div
            className={`austen-open-book ${isPageTurning ? "folio-page-turning" : ""}`}
          >
            <div className="austen-left-page">
              <div className="austen-running-bar">
                <span>YENİ BASKI  ·  GEMINI MANAGED AGENT</span>
                <span>MMXXVI</span>
              </div>

              <div className="austen-plate-mat">
                <div
                  className="austen-plate-stage"
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "24px 28px",
                    textAlign: "center",
                  }}
                >
                  <div>
                    <div
                      style={{
                        fontFamily: "var(--font-cinzel)",
                        fontSize: "12px",
                        letterSpacing: "0.153em",
                        color: "var(--folio-accent)",
                        textTransform: "uppercase",
                        marginBottom: "8px",
                      }}
                    >
                      {agentName.toUpperCase()}  ·  {modelName.toUpperCase()}
                    </div>
                    <div
                      style={{
                        fontFamily: "var(--font-garamond)",
                        fontStyle: "italic",
                        fontSize: "clamp(19px, 1.35vw, 23px)",
                        color: "var(--folio-ink)",
                      }}
                    >
                      {activeStageLabel}
                    </div>
                  </div>

                  <div
                    style={{
                      width: "100%",
                      textAlign: "left",
                      display: "flex",
                      flexDirection: "column",
                      gap: "5px",
                      borderTop: "1px solid var(--folio-rule)",
                      paddingTop: "10px",
                    }}
                  >
                    {latestLogs.map((log) => (
                      <div
                        key={log.id}
                        style={{
                          fontFamily: "var(--font-garamond)",
                          fontSize: "14px",
                          color: "var(--folio-ink)",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        <span
                          style={{
                            fontFamily: "var(--font-cinzel)",
                            fontSize: "10.5px",
                            color: "var(--folio-accent)",
                            marginRight: "8px",
                          }}
                        >
                          {log.timestamp}
                        </span>
                        <span>{log.title}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="austen-plate-caption-row">
                  <span className="austen-plate-number">CANLI İŞLENİYOR</span>
                  <span className="austen-plate-caption">Sesli Kitap Baskısı</span>
                </div>
              </div>

              <div className="austen-footer-bar">
                <span>RESİMLİ SESLİ KİTAP</span>
                <span>{isRunningAgent ? "HAZIRLANIYOR" : "TAMAMLANDI"}</span>
              </div>
            </div>

            <div className="austen-right-page">
              <div className="austen-running-bar">
                <span>YENİ SİPARİŞ</span>
                <span>BÖLÜM I</span>
              </div>
              <div className="austen-speaker-band">
                <div>
                  <span
                    className="austen-speaker-name"
                    style={{ color: "var(--folio-accent)" }}
                  >
                    ATÖLYE
                  </span>
                  <span className="austen-speaker-role">
                    {`  —  Aşama ${ROMAN_NUMERALS[activeStageIdx] || "I"} / V`}
                  </span>
                </div>
              </div>
              <div className="austen-folio-body">
                {PIPELINE_STAGES.map((st) => {
                  const turnStateClass =
                    st.index === activeStageIdx
                      ? "state-active"
                      : st.index < activeStageIdx
                      ? "state-past"
                      : "state-future";
                  return (
                    <div key={st.index} className={`austen-turn-block ${turnStateClass}`}>
                      <div className="austen-turn-rubric">{st.code}</div>
                      <p className="austen-turn-text">{st.title}</p>
                    </div>
                  );
                })}
                {agentError && (
                  <div className="austen-turn-block state-active">
                    <div className="austen-turn-rubric" style={{ color: "#9E332B" }}>
                      UYARI
                    </div>
                    <p className="austen-turn-text" style={{ color: "#9E332B" }}>
                      {agentError}
                    </p>
                  </div>
                )}
              </div>
              <div className="austen-footer-bar">
                <div
                  className="austen-progress-filament"
                  style={{ width: `${((activeStageIdx + 1) / 5) * 100}%` }}
                />
                <span>SAHNE I</span>
                <span>FOLYO I.1</span>
              </div>
            </div>
          </div>

          <div className="austen-margin-bar">
            <span>{isOnline ? "ÇEVRİMİÇİ ÜRETİM" : "ÇEVRİMDIŞI"}</span>
            <button
              type="button"
              onClick={() => abortControllerRef.current?.abort()}
              className="austen-margin-link"
            >
              İPTAL ET VE KÜTÜPHANEYE DÖN
            </button>
          </div>
        </div>
      )}

      {/* ====================================================================
          GÖRÜNÜM 3: İKİ SAYFALI AÇIK KİTAP OKUYUCU (EPUB & SESLİ OKUMA)
          ==================================================================== */}
      {viewMode === "reader" && (
        <div className="austen-spread-viewport">
          {showOpeningTitleCard ? (
            <div
              className="austen-opening-title-card"
              onClick={() => seekToFolioAndTurn(0, 0)}
              title="Sayfayı çevirmek için tıklayın"
            >
              <div className="austen-opening-title-inner">
                <div>
                  <div
                    style={{
                      fontFamily: "var(--font-cinzel)",
                      fontSize: "15px",
                      letterSpacing: "0.153em",
                      color: "var(--folio-accent)",
                      textTransform: "uppercase",
                      marginBottom: "10px",
                    }}
                  >
                    {storybook.genreFooterLeft || "TÜRKÇE SESLİ KİTAP"}
                  </div>
                  <h1
                    style={{
                      fontFamily: "var(--font-cormorant)",
                      fontSize: "clamp(42px, 4vw, 62px)",
                      fontWeight: 500,
                      color: "var(--folio-ink)",
                      margin: "0 0 8px 0",
                    }}
                  >
                    {storybook.title}
                  </h1>
                  <div
                    style={{
                      fontFamily: "var(--font-cinzel)",
                      fontSize: "15px",
                      letterSpacing: "0.12em",
                      color: "var(--folio-muted)",
                    }}
                  >
                    {storybook.author} &nbsp;·&nbsp; {storybook.year || "2026"}
                  </div>
                </div>
                <div
                  style={{
                    backgroundColor: "var(--folio-card)",
                    border: "1px solid var(--folio-rule)",
                    padding: "14px 12px",
                    maxWidth: "680px",
                    width: "100%",
                  }}
                >
                  <div
                    style={{
                      aspectRatio: "16 / 9",
                      border: "1px solid var(--folio-rule)",
                      overflow: "hidden",
                    }}
                  >
                    <img
                      src={storybook.charSheetImageUrl || storybook.coverImageUrl}
                      alt={storybook.title}
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    />
                  </div>
                </div>
                <div
                  style={{
                    fontFamily: "var(--font-garamond)",
                    fontStyle: "italic",
                    fontSize: "19px",
                    color: "var(--folio-ink)",
                  }}
                >
                  Okumaya başlamak için sayfaya dokunun
                </div>
              </div>
            </div>
          ) : (
            <div
              className={`austen-open-book ${isPageTurning ? "folio-page-turning" : ""}`}
            >
              {/* SOL SAYFA: KAPAK / LEVHA + CANLI ANLATICI & HIZ KONTROLLERİ */}
              <div className="austen-left-page">
                <div className="austen-running-bar">
                  <span>{formattedBookHeaderLeft}</span>
                  <span>{storybook.year || "2026"}</span>
                </div>

                <div className="austen-plate-mat">
                  <div
                    className={`austen-plate-stage ${
                      isDioramaUnfolding ? "folio-diorama-unfolding" : ""
                    }`}
                    onClick={handleCyclePlate}
                    title="Görseller arasında geçiş yapmak için tıklayın"
                  >
                    <img
                      src={
                        currentPlate?.imageDataUrl ||
                        currentPlate?.imageUrl ||
                        currentPage?.dioramaUrl ||
                        currentPage?.imageUrl ||
                        storybook.coverImageUrl
                      }
                      alt={currentPlate?.title || currentPage?.imageCaption}
                    />
                  </div>

                  <div className="austen-plate-caption-row">
                    <button
                      type="button"
                      onClick={() => setShowChaptersModal(true)}
                      className="austen-plate-number"
                      title="Bölüm listesini aç"
                    >
                      {canonicalPlateLabel} &nbsp;·&nbsp; BÖLÜMLER ({chapterList.length})
                    </button>
                    <span className="austen-plate-caption">
                      {currentPlate?.title || currentPage?.imageCaption}
                    </span>
                  </div>
                </div>

                {/* Okuma Sırasında Anlık Anlatıcı & Hız Seçim Çubuğu */}
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: "10px",
                    padding: "10px 2px 6px",
                    fontSize: "17px",
                    color: "var(--folio-muted)",
                  }}
                >
                  <label style={{ fontStyle: "italic" }}>
                    Karakter / Anlatıcı:{" "}
                    <select
                      aria-label="Karakter veya anlatıcı seç"
                      value={narratorVoice}
                      onChange={(e) => handleSelectNarrator(e.target.value, false)}
                      className="folio-inline-select"
                    >
                      {EMBEDDED_NARRATORS.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.labelTr}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                    <span style={{ fontStyle: "italic" }}>Hız:</span>
                    {[0.85, 1.0, 1.15, 1.35].map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => handleChangeSpeechRate(r)}
                        className={`austen-margin-link ${
                          Math.abs(speechRate - r) < 0.03 ? "is-active" : ""
                        }`}
                        style={{ fontSize: "12px" }}
                      >
                        {r}×
                      </button>
                    ))}
                  </div>
                </div>

                <div className="austen-footer-bar">
                  <span>{storybook.genreFooterLeft || "TÜRKÇE SESLİ KİTAP"}</span>
                  <span>
                    {useMasterMp4Track
                      ? "STÜDYO ÇOKLU KARAKTER SESİ"
                      : "GÖMÜLÜ ÇEVRİMDIŞI KARAKTER SESİ"}
                  </span>
                </div>
              </div>

              {/* SAĞ SAYFA: 3 DURUMLU CANLI VURGULU TÜRKÇE METİN */}
              <div
                className={`austen-right-page ${
                  isRightFolioFading ? "folio-right-page-fading" : ""
                }`}
              >
                <div className="austen-running-bar">
                  <span>{storybook.title.toUpperCase()}</span>
                  <span>{currentPage?.chapterTitle || "BÖLÜM I"}</span>
                </div>

                <div className="austen-speaker-band">
                  <div>
                    <span
                      className="austen-speaker-name"
                      style={{
                        color:
                          activeLineIdx >= 0 &&
                          activeLineIdx < 999 &&
                          activeLine?.isDialogue
                            ? "var(--folio-accent)"
                            : "var(--folio-muted)",
                      }}
                    >
                      {activeLineIdx >= 0 && activeLineIdx < 999
                        ? activeLine?.speakerLabel ||
                          activeNarratorProfile.name.toUpperCase()
                        : activeNarratorProfile.name.toUpperCase()}
                    </span>
                    <span className="austen-speaker-role">
                      {`  —  ${activeNarratorProfile.roleTr}`}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={handleToggleNarration}
                    className={`austen-margin-link ${isPlayingAudio ? "is-active" : ""}`}
                    style={{ fontSize: "11.5px" }}
                    title="Sesli okumayı başlat / duraklat"
                  >
                    {useMasterMp4Track
                      ? `${formatTimecode(playbackTimeSec)} / ${formatTimecode(totalDurSec)}`
                      : `SAYFA ${currentPageIdx + 1} / ${storybook.pages.length}`}{" "}
                    &nbsp;·&nbsp; {isPlayingAudio ? "DURAKLAT" : "DİNLE"}
                  </button>
                </div>

                <div className="austen-folio-body">
                  {dialogueLines.map((line, idx) => {
                    const prevSpeaker = idx > 0 ? dialogueLines[idx - 1]?.speaker : null;
                    const showRubric =
                      Boolean(line.isDialogue) &&
                      multiVoiceDialogue &&
                      line.speaker !== prevSpeaker;

                    const turnStateClass =
                      activeLineIdx === -1
                        ? "state-future"
                        : activeLineIdx === 999
                        ? "state-past"
                        : idx === activeLineIdx
                        ? "state-active"
                        : idx < activeLineIdx
                        ? "state-past"
                        : "state-future";

                    return (
                      <div
                        key={idx}
                        onClick={() => seekToFolioAndTurn(currentPageIdx, idx)}
                        className={`austen-turn-block ${turnStateClass}`}
                        title="Bu paragraftan okumaya başlamak için tıklayın"
                      >
                        {showRubric && (
                          <div className="austen-turn-rubric">
                            {line.speakerLabel || line.speaker.toUpperCase()}
                          </div>
                        )}
                        <p className="austen-turn-text">{line.text}</p>
                      </div>
                    );
                  })}
                </div>

                <div className="austen-footer-bar">
                  <div
                    className="austen-progress-filament"
                    style={{
                      width: `${Math.min(100, Math.max(0, chapterProgress * 100))}%`,
                    }}
                  />
                  <span>{currentPage?.sceneLabel || "BÖLÜM I"}</span>
                  <span
                    onClick={() =>
                      seekToFolioAndTurn(
                        (currentPageIdx + 1) % storybook.pages.length,
                        0
                      )
                    }
                    style={{ cursor: "pointer" }}
                    title="Sonraki sayfaya geç"
                  >
                    {currentPage?.folioLabel || `FOLYO ${currentPageIdx + 1}`} (
                    {currentPageIdx + 1}/{storybook.pages.length})
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Alt Kenar Kontrol Çubuğu */}
          <div className="austen-margin-bar">
            <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
              <button
                type="button"
                onClick={handleCloseBookToCover}
                className="austen-margin-link"
              >
                &larr; KÜTÜPHANE &amp; EPUB
              </button>
              <span>·</span>
              <button
                type="button"
                onClick={handleToggleNarration}
                className={`austen-margin-link ${isPlayingAudio ? "is-active" : ""}`}
              >
                {isPlayingAudio ? "DURAKLAT" : "SESLİ OKU"}
              </button>
              <span>·</span>
              <button
                type="button"
                onClick={() => setShowChaptersModal(true)}
                className="austen-margin-link"
              >
                İÇİNDEKİLER ({chapterList.length})
              </button>
              <span>·</span>
              <button
                type="button"
                onClick={() => setIsMusicEnabled((prev) => !prev)}
                className={`austen-margin-link ${isMusicEnabled ? "is-active" : ""}`}
              >
                ODA MÜZİĞİ: {isMusicEnabled ? "AÇIK" : "KAPALI"}
              </button>
              <span>·</span>
              <button
                type="button"
                onClick={() => setMultiVoiceDialogue((prev) => !prev)}
                className={`austen-margin-link ${multiVoiceDialogue ? "is-active" : ""}`}
              >
                ÇOKLU SES: {multiVoiceDialogue ? "AÇIK" : "TEK ANLATICI"}
              </button>
              {statusNote && (
                <>
                  <span>·</span>
                  <span
                    style={{
                      fontFamily: "var(--font-garamond)",
                      fontStyle: "italic",
                      textTransform: "none",
                      letterSpacing: "normal",
                      fontSize: "14px",
                      color: "var(--folio-accent)",
                    }}
                  >
                    {statusNote}
                  </span>
                </>
              )}
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
              <button
                type="button"
                onClick={() =>
                  currentPageIdx > 0 && seekToFolioAndTurn(currentPageIdx - 1, 0)
                }
                disabled={currentPageIdx === 0}
                className="austen-margin-link"
              >
                &lsaquo; ÖNCEKİ SAYFA
              </button>
              <span>
                {currentPageIdx + 1} / {storybook.pages.length}
              </span>
              <button
                type="button"
                onClick={() =>
                  currentPageIdx < storybook.pages.length - 1 &&
                  seekToFolioAndTurn(currentPageIdx + 1, 0)
                }
                disabled={currentPageIdx >= storybook.pages.length - 1}
                className="austen-margin-link"
              >
                SONRAKİ SAYFA &rsaquo;
              </button>
              {isOnline && !storybook.isEpub && (
                <>
                  <span>·</span>
                  <button
                    type="button"
                    onClick={handleRepaintCurrentPlate}
                    disabled={isRegeneratingPlate}
                    className="austen-margin-link"
                  >
                    {isRegeneratingPlate ? "ÇİZİLİYOR…" : "LEVHA YENİLE"}
                  </button>
                </>
              )}
              <span>·</span>
              <button
                type="button"
                onClick={() => setShowAgentSpecModal(true)}
                className="austen-margin-link"
              >
                KÜNYE
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          MODAL 1: EPUB BÖLÜMLER / İÇİNDEKİLER GEZGİNİ
          ==================================================================== */}
      {showChaptersModal && (
        <div
          className="folio-modal-backdrop"
          onClick={() => setShowChaptersModal(false)}
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(30, 27, 24, 0.38)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "24px",
            zIndex: 50,
          }}
        >
          <div
            className="folio-modal-sheet"
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: "var(--folio-paper)",
              border: "1px solid var(--folio-rule)",
              padding: "24px 32px",
              maxWidth: "740px",
              width: "100%",
              maxHeight: "86vh",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "baseline",
                borderBottom: "1px solid var(--folio-rule)",
                paddingBottom: "12px",
                marginBottom: "16px",
              }}
            >
              <div>
                <div
                  style={{
                    fontFamily: "var(--font-cinzel)",
                    fontSize: "12px",
                    letterSpacing: "0.129em",
                    color: "var(--folio-accent)",
                  }}
                >
                  İÇİNDEKİLER &amp; BÖLÜM GEZGİNİ
                </div>
                <h3
                  style={{
                    fontFamily: "var(--font-cormorant)",
                    fontSize: "28px",
                    fontWeight: 500,
                    margin: "4px 0 0",
                  }}
                >
                  {storybook.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowChaptersModal(false)}
                className="austen-margin-link"
              >
                KAPAT &times;
              </button>
            </div>

            <div className="epub-chapter-scroll">
              {chapterList.map((ch, idx) => {
                const isCurrent =
                  currentPageIdx >= ch.firstPageIdx &&
                  currentPageIdx < ch.firstPageIdx + ch.folioCount;
                return (
                  <button
                    key={`${ch.chapterIndex}_${idx}`}
                    type="button"
                    onClick={() => {
                      setShowChaptersModal(false);
                      seekToFolioAndTurn(ch.firstPageIdx, 0);
                    }}
                    className="folio-contents-row"
                    style={{
                      color: isCurrent ? "var(--folio-accent)" : undefined,
                      fontWeight: isCurrent ? 600 : 400,
                      padding: "6px 0",
                    }}
                  >
                    <span className="folio-contents-roman">{idx + 1}.</span>
                    <span className="folio-contents-title">{ch.title}</span>
                    <span className="folio-contents-leader" />
                    <span className="folio-contents-meta">
                      {ch.folioCount} sayfa (s.{ch.firstPageIdx + 1})
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          MODAL 2: YAPAY ZEKA İLE YENİ MASAL OLUŞTURMA (OPSİYONEL)
          ==================================================================== */}
      {showCommissionModal && (
        <div
          className="folio-modal-backdrop"
          onClick={() => setShowCommissionModal(false)}
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(30, 27, 24, 0.38)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "24px",
            zIndex: 50,
          }}
        >
          <div
            className="folio-modal-sheet"
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: "var(--folio-paper)",
              border: "1px solid var(--folio-rule)",
              padding: "24px 32px",
              maxWidth: "780px",
              width: "100%",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "baseline",
                borderBottom: "1px solid var(--folio-rule)",
                paddingBottom: "12px",
                marginBottom: "16px",
              }}
            >
              <div>
                <div
                  style={{
                    fontFamily: "var(--font-cinzel)",
                    fontSize: "12px",
                    letterSpacing: "0.129em",
                    color: "var(--folio-accent)",
                  }}
                >
                  GEMINI MANAGED AGENT
                </div>
                <h3
                  style={{
                    fontFamily: "var(--font-cormorant)",
                    fontSize: "28px",
                    fontWeight: 500,
                    margin: "4px 0 0",
                  }}
                >
                  Resimli Sesli Masal Oluştur
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCommissionModal(false)}
                className="austen-margin-link"
              >
                KAPAT &times;
              </button>
            </div>

            <form onSubmit={handleCommissionStorybook}>
              <label
                htmlFor="commission-prompt-modal"
                className="austen-turn-rubric"
                style={{ display: "block", marginBottom: "6px" }}
              >
                HİKÂYE KONUSU
              </label>
              <textarea
                id="commission-prompt-modal"
                rows={4}
                value={commissionPrompt}
                onChange={(e) => setCommissionPrompt(e.target.value)}
                className="folio-manuscript-textarea"
                style={{ marginBottom: "16px" }}
              />
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "12px",
                }}
              >
                <select
                  aria-label="Görsel stil"
                  value={visualStyle}
                  onChange={(e) => setVisualStyle(e.target.value)}
                  className="folio-inline-select"
                  style={{ fontSize: "17px", maxWidth: "420px" }}
                >
                  {VISUAL_STYLE_PRESETS.map((p) => (
                    <option key={p.id} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
                <button type="submit" className="folio-commission-link">
                  ESERİ HAZIRLA &rarr;
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================================
          MODAL 3: KÜNYE, ÇEVRİMDIŞI ANLATICI DURUMU & AJAN YAPISI
          ==================================================================== */}
      {showAgentSpecModal && (
        <div
          className="folio-modal-backdrop"
          onClick={() => setShowAgentSpecModal(false)}
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(30, 27, 24, 0.35)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "24px",
            zIndex: 50,
          }}
        >
          <div
            className="folio-modal-sheet"
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: "var(--folio-paper)",
              border: "1px solid var(--folio-rule)",
              padding: "24px 32px",
              maxWidth: "860px",
              width: "100%",
              maxHeight: "88vh",
              overflowY: "auto",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "baseline",
                borderBottom: "1px solid var(--folio-rule)",
                paddingBottom: "12px",
                marginBottom: "18px",
              }}
            >
              <div>
                <div
                  style={{
                    fontFamily: "var(--font-cinzel)",
                    fontSize: "12px",
                    letterSpacing: "0.129em",
                    color: "var(--folio-accent)",
                  }}
                >
                  KÜNYE &amp; GÖMÜLÜ ÇEVRİMDIŞI ANLATICILAR
                </div>
                <h3
                  style={{
                    fontFamily: "var(--font-cormorant)",
                    fontSize: "28px",
                    fontWeight: 500,
                    margin: "4px 0 0",
                  }}
                >
                  sesli kitap — Çevrimdışı EPUB &amp; {EMBEDDED_NARRATORS.length} Uygulama Karakteri
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAgentSpecModal(false)}
                className="austen-margin-link"
              >
                KAPAT &times;
              </button>
            </div>

            <div
              style={{
                marginBottom: "18px",
                padding: "12px 14px",
                backgroundColor: "var(--folio-card)",
                border: "1px solid var(--folio-rule)",
                fontSize: "17px",
                lineHeight: 1.5,
              }}
            >
              <div>
                <strong>Bağlantı Durumu:</strong>{" "}
                {isOnline
                  ? "Çevrimiçi (Kitap karakter sesleri ve çevrimdışı motor hazır)"
                  : "Çevrimdışı (Önbellek ve yerel Türkçe motor devrede)"}
              </div>
              <div>
                <strong>Sistem Türkçe Sesleri:</strong> {trVoiceCount} adet Türkçe ses, toplam{" "}
                {totalSystemVoices} yerel ses algılandı.
              </div>
              <div>
                <strong>Uygulamadaki Tüm Karakterler ({EMBEDDED_NARRATORS.length}):</strong>{" "}
                {EMBEDDED_NARRATORS.map((n) => n.name).join(", ")}.
              </div>
              <div style={{ marginTop: "8px" }}>
                <label style={{ display: "inline-flex", alignItems: "center", gap: "8px", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={preferOfflineEngine}
                    onChange={(e) => setPreferOfflineEngine(e.target.checked)}
                    className="epub-range-input"
                  />
                  Klasik kitaplarda da stüdyo kaydı yerine yalnızca yerel Türkçe motorunu kullan
                </label>
              </div>
            </div>

            <div
              className="folio-colophon-grid"
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr 1fr",
                gap: "16px",
                marginBottom: "18px",
              }}
            >
              <div>
                <label
                  style={{
                    display: "block",
                    fontFamily: "var(--font-cinzel)",
                    fontSize: "11px",
                    color: "var(--folio-muted)",
                    marginBottom: "4px",
                  }}
                >
                  MANAGED AGENT ID
                </label>
                <input
                  type="text"
                  value={agentName}
                  onChange={(e) => setAgentName(e.target.value)}
                  style={{
                    width: "100%",
                    backgroundColor: "transparent",
                    border: "none",
                    borderBottom: "1px solid var(--folio-rule)",
                    padding: "6px 2px",
                    fontFamily: "var(--font-mono)",
                    fontSize: "12px",
                  }}
                />
              </div>
              <div>
                <label
                  style={{
                    display: "block",
                    fontFamily: "var(--font-cinzel)",
                    fontSize: "11px",
                    color: "var(--folio-muted)",
                    marginBottom: "4px",
                  }}
                >
                  AGENT MODEL
                </label>
                <input
                  type="text"
                  value={modelName}
                  onChange={(e) => setModelName(e.target.value)}
                  style={{
                    width: "100%",
                    backgroundColor: "transparent",
                    border: "none",
                    borderBottom: "1px solid var(--folio-rule)",
                    padding: "6px 2px",
                    fontFamily: "var(--font-mono)",
                    fontSize: "12px",
                  }}
                />
              </div>
              <div>
                <label
                  style={{
                    display: "block",
                    fontFamily: "var(--font-cinzel)",
                    fontSize: "11px",
                    color: "var(--folio-muted)",
                    marginBottom: "4px",
                  }}
                >
                  CLI KURULUM KOMUTU
                </label>
                <div
                  style={{
                    borderBottom: "1px solid var(--folio-rule)",
                    padding: "6px 2px",
                    fontFamily: "var(--font-mono)",
                    fontSize: "11px",
                    color: "var(--folio-muted)",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                  title={GEMINI_API_CLI_INSTALL_CMD}
                >
                  {GEMINI_API_CLI_INSTALL_CMD}
                </div>
              </div>
            </div>

            <pre
              style={{
                backgroundColor: "var(--folio-card)",
                border: "1px solid var(--folio-rule)",
                padding: "12px",
                fontFamily: "var(--font-mono)",
                fontSize: "11.5px",
                color: "var(--folio-muted)",
                whiteSpace: "pre-wrap",
                maxHeight: "220px",
                overflowY: "auto",
                margin: 0,
              }}
            >
              {AGENTS_MD_CONTENT}
            </pre>
          </div>
        </div>
      )}

      {/* iOS PWA Kurulum Yönergesi */}
      {showIOSInstallGuide && (
        <div
          className="folio-modal-backdrop"
          onClick={() => setShowIOSInstallGuide(false)}
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(30, 27, 24, 0.4)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "24px",
            zIndex: 60,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: "var(--folio-paper)",
              border: "1px solid var(--folio-rule)",
              padding: "24px",
              maxWidth: "420px",
              width: "100%",
            }}
          >
            <h3 style={{ fontFamily: "var(--font-cormorant)", fontSize: "26px", margin: "0 0 10px" }}>
              iPhone / iPad’e Yükle
            </h3>
            <p style={{ fontSize: "18px", lineHeight: 1.5, margin: "0 0 16px" }}>
              1. Safari araç çubuğundaki <strong>Paylaş</strong> simgesine dokunun.
              <br />
              2. Aşağı kaydırıp <strong>Ana Ekrana Ekle</strong> seçeneğini seçin.
            </p>
            <button
              type="button"
              onClick={() => setShowIOSInstallGuide(false)}
              className="folio-commission-link"
            >
              TAMAM
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
