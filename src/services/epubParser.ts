import JSZip from "jszip";
import { CharacterVoice, DialogueLine, Storybook, StorybookPage } from "../types";
import { EDITION_PALETTES } from "../data/presets";
import { EMBEDDED_NARRATORS, getEmbeddedNarrator } from "./offlineNarratorEngine";

const ROMANS = [
  "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X",
  "XI", "XII", "XIII", "XIV", "XV", "XVI", "XVII", "XVIII", "XIX", "XX",
];

function toRoman(num: number): string {
  if (num >= 1 && num <= ROMANS.length) return ROMANS[num - 1];
  return String(num);
}

function escapeXml(str: string): string {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Kitap kapağı bulunamazsa #F6F2EA parşömen estetiğinde SVG kapak görseli üretir (100% çevrimdışı).
 */
export function buildEpubCoverSvgDataUrl(
  title: string,
  author: string,
  palette = EDITION_PALETTES.regency.palette
): string {
  const safeTitle = escapeXml((title || "Türkçe Sesli Kitap").slice(0, 48));
  const safeAuthor = escapeXml((author || "Bilinmeyen Yazar").slice(0, 44));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720" width="1280" height="720">
    <rect width="1280" height="720" fill="${palette.paper}"/>
    <rect x="44" y="40" width="1192" height="640" fill="${palette.card}" stroke="${palette.rule}" stroke-width="2"/>
    <rect x="70" y="66" width="1140" height="588" fill="${palette.paper}" stroke="${palette.accent}" stroke-opacity="0.45" stroke-width="1.5"/>
    <circle cx="640" cy="235" r="78" fill="none" stroke="${palette.accent}" stroke-opacity="0.4" stroke-width="2"/>
    <path d="M594 238 C614 230, 628 234, 640 245 C652 234, 666 230, 686 238 L686 276 C666 268, 652 272, 640 282 C628 272, 614 268, 594 276 Z" fill="${palette.card}" stroke="${palette.ink}" stroke-width="2.5" stroke-linejoin="round"/>
    <line x1="640" y1="245" x2="640" y2="282" stroke="${palette.accent}" stroke-width="2"/>
    <line x1="420" y1="358" x2="860" y2="358" stroke="${palette.rule}" stroke-width="1.5"/>
    <text x="640" y="425" text-anchor="middle" fill="${palette.ink}" font-family="Georgia, serif" font-size="42" font-weight="500">${safeTitle}</text>
    <text x="640" y="480" text-anchor="middle" fill="${palette.muted}" font-family="Georgia, serif" font-size="22" font-style="italic">${safeAuthor}</text>
    <text x="640" y="560" text-anchor="middle" fill="${palette.accent}" font-family="Georgia, serif" font-size="14" letter-spacing="4">ÇEVRİMDIŞI EPUB SESLİ KİTAP BASKISI</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function resolveZipPath(baseDir: string, relHref: string): string {
  const cleanHref = decodeURIComponent(relHref.split("#")[0].split("?")[0]).replace(/\\/g, "/");
  if (!baseDir) return cleanHref.replace(/^\/+/, "");
  const parts = `${baseDir}/${cleanHref}`.split("/");
  const resolved: string[] = [];
  for (const part of parts) {
    if (!part || part === ".") continue;
    if (part === "..") resolved.pop();
    else resolved.push(part);
  }
  return resolved.join("/");
}

function getZipFileCaseInsensitive(zip: JSZip, targetPath: string): JSZip.JSZipObject | null {
  const direct = zip.file(targetPath);
  if (direct) return direct;
  const lower = targetPath.toLowerCase();
  for (const key of Object.keys(zip.files)) {
    if (key.toLowerCase() === lower && !zip.files[key].dir) {
      return zip.files[key];
    }
  }
  return null;
}

function guessMimeFromFilename(name: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".svg")) return "image/svg+xml";
  return "image/jpeg";
}

function cleanInlineText(raw: string): string {
  return String(raw || "")
    .replace(/\u00AD/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Türkçe metinlerde anlatıcı prose ile diyalog ("...", “...”, «...», — ...) turlarını ayırır.
 */
function parseParagraphIntoDialogueLines(
  paragraph: string,
  primaryNarratorId: string,
  multiVoiceDialogue: boolean
): DialogueLine[] {
  const primaryNarrator = getEmbeddedNarrator(primaryNarratorId);
  const clean = cleanInlineText(paragraph);
  if (!clean) return [];

  if (!multiVoiceDialogue) {
    return [
      {
        speaker: primaryNarrator.name,
        speakerLabel: primaryNarrator.name.toUpperCase(),
        voiceRoleLabel: primaryNarrator.roleTr,
        isDialogue: false,
        voiceName: primaryNarrator.id,
        text: clean,
        durationSeconds: Math.max(2.0, Number((clean.length / 13.5).toFixed(2))),
      },
    ];
  }

  // Detect Turkish em-dash dialogue lines ("— Merhaba..." or "- Nereye gidiyorsun?")
  if (/^[—–-]\s+/.test(clean)) {
    const dialogueVoice =
      primaryNarrator.voiceId === "Charon"
        ? getEmbeddedNarrator("mrs_bennet")
        : getEmbeddedNarrator("mr_bennet");
    return [
      {
        speaker: dialogueVoice.name,
        speakerLabel: `DİYALOG (${dialogueVoice.name.toUpperCase()})`,
        voiceRoleLabel: dialogueVoice.roleTr,
        isDialogue: true,
        voiceName: dialogueVoice.id,
        text: clean,
        durationSeconds: Math.max(1.8, Number((clean.length / 14).toFixed(2))),
      },
    ];
  }

  // Split quoted segments (“...” or "...") inside prose paragraphs
  const quoteRegex = /([“"«][^”"»]{3,}[”"»])/g;
  const parts = clean.split(quoteRegex).map((p) => p.trim()).filter(Boolean);

  if (parts.length <= 1) {
    const isPureQuote = /^[“"«].+[”"»]$/.test(clean);
    const voice = isPureQuote
      ? primaryNarrator.voiceId === "Aoede"
        ? getEmbeddedNarrator("alice")
        : getEmbeddedNarrator("mrs_bennet")
      : primaryNarrator;
    return [
      {
        speaker: isPureQuote ? voice.name : primaryNarrator.name,
        speakerLabel: isPureQuote ? `DİYALOG (${voice.name.toUpperCase()})` : primaryNarrator.name.toUpperCase(),
        voiceRoleLabel: isPureQuote ? voice.roleTr : primaryNarrator.roleTr,
        isDialogue: isPureQuote,
        voiceName: voice.id,
        text: clean,
        durationSeconds: Math.max(1.8, Number((clean.length / 13.8).toFixed(2))),
      },
    ];
  }

  const dialogueVoices = ["mrs_bennet", "mr_bennet", "alice", "sherlock_holmes", "aunt_polly", "filby"].filter(
    (id) => id !== primaryNarrator.id
  );
  let quoteTurn = 0;

  return parts.map((segment) => {
    const isQuote = /^[“"«].+[”"»]$/.test(segment);
    if (isQuote) {
      const voiceId = dialogueVoices[quoteTurn % dialogueVoices.length] || "Aoede";
      quoteTurn++;
      const voice = getEmbeddedNarrator(voiceId);
      return {
        speaker: "Diyalog",
        speakerLabel: `DİYALOG (${voice.name.toUpperCase()})`,
        voiceRoleLabel: voice.roleTr,
        isDialogue: true,
        voiceName: voice.id,
        text: segment,
        durationSeconds: Math.max(1.6, Number((segment.length / 14).toFixed(2))),
      };
    }
    return {
      speaker: primaryNarrator.name,
      speakerLabel: primaryNarrator.name.toUpperCase(),
      voiceRoleLabel: primaryNarrator.roleTr,
      isDialogue: false,
      voiceName: primaryNarrator.id,
      text: segment,
      durationSeconds: Math.max(1.6, Number((segment.length / 13.5).toFixed(2))),
    };
  });
}

interface ParsedChapterRaw {
  title: string;
  paragraphs: string[];
  chapterImageDataUrl?: string;
}

function extractParagraphsFromXhtml(
  xhtmlContent: string,
  fallbackTitle: string
): ParsedChapterRaw {
  const parser = new DOMParser();
  let doc = parser.parseFromString(xhtmlContent, "application/xhtml+xml");
  if (doc.querySelector("parsererror")) {
    doc = parser.parseFromString(xhtmlContent, "text/html");
  }

  const body = doc.body || doc.documentElement;
  if (!body) {
    return { title: fallbackTitle, paragraphs: [] };
  }

  // Remove non-readable elements
  body.querySelectorAll("script, style, nav, svg").forEach((el) => el.remove());

  let detectedTitle = fallbackTitle;
  const headingEl = body.querySelector("h1, h2, h3, title");
  if (headingEl && cleanInlineText(headingEl.textContent || "")) {
    const candidate = cleanInlineText(headingEl.textContent || "");
    if (candidate.length <= 120) {
      detectedTitle = candidate;
    }
  }

  const rawParagraphs: string[] = [];
  const blockNodes = body.querySelectorAll("h1, h2, h3, h4, p, blockquote, li");

  if (blockNodes.length > 0) {
    blockNodes.forEach((node) => {
      const txt = cleanInlineText(node.textContent || "");
      if (txt.length >= 2) {
        // Avoid duplicating exact chapter title if it appears as first p/h1 and equals detectedTitle
        if (rawParagraphs.length === 0 && txt === detectedTitle && /^h[1-4]$/i.test(node.tagName)) {
          return;
        }
        rawParagraphs.push(txt);
      }
    });
  } else {
    const fallbackText = cleanInlineText(body.textContent || "");
    if (fallbackText) {
      fallbackText
        .split(/\n{2,}/)
        .map((s) => cleanInlineText(s))
        .filter(Boolean)
        .forEach((p) => rawParagraphs.push(p));
    }
  }

  // Split very long paragraphs (> 680 chars) into comfortable folio-sized paragraphs
  const balancedParagraphs: string[] = [];
  for (const p of rawParagraphs) {
    if (p.length <= 680) {
      balancedParagraphs.push(p);
    } else {
      const sentences = p.split(/(?<=[.!?…])\s+/);
      let buf = "";
      for (const s of sentences) {
        if ((buf + " " + s).trim().length <= 540) {
          buf = (buf ? buf + " " : "") + s;
        } else {
          if (buf) balancedParagraphs.push(buf);
          buf = s;
        }
      }
      if (buf) balancedParagraphs.push(buf);
    }
  }

  return {
    title: detectedTitle,
    paragraphs: balancedParagraphs,
  };
}

function paginateChapterIntoFolios(
  chapter: ParsedChapterRaw,
  chapterIdx: number,
  startingPageNumber: number,
  bookTitle: string,
  coverDataUrl: string,
  primaryNarratorId: string,
  multiVoiceDialogue: boolean
): StorybookPage[] {
  const paragraphs = chapter.paragraphs;
  if (paragraphs.length === 0) return [];

  const FOLIO_CHAR_TARGET = 760;
  const FOLIO_MAX_PARAGRAPHS = 5;
  const folios: string[][] = [];
  let currentBatch: string[] = [];
  let currentChars = 0;

  for (const p of paragraphs) {
    const nextChars = currentChars + p.length;
    if (
      currentBatch.length > 0 &&
      (nextChars > FOLIO_CHAR_TARGET || currentBatch.length >= FOLIO_MAX_PARAGRAPHS)
    ) {
      folios.push(currentBatch);
      currentBatch = [p];
      currentChars = p.length;
    } else {
      currentBatch.push(p);
      currentChars = nextChars;
    }
  }
  if (currentBatch.length > 0) folios.push(currentBatch);

  const chapterRoman = toRoman(chapterIdx + 1);
  const plateImage = chapter.chapterImageDataUrl || coverDataUrl;

  return folios.map((batch, fIdx) => {
    const dialogueLines = batch.flatMap((para) =>
      parseParagraphIntoDialogueLines(para, primaryNarratorId, multiVoiceDialogue)
    );
    const pageNum = startingPageNumber + fIdx;

    return {
      pageNumber: pageNum,
      sceneIdx: chapterIdx,
      chapterIndex: chapterIdx,
      sceneLabel: `BÖLÜM ${chapterRoman}`,
      folioLabel: `FOLYO ${chapterRoman}.${fIdx + 1}`,
      chapterTitle: chapter.title.toUpperCase(),
      narrativeText: batch.join("\n\n"),
      illustrationPrompt: `${bookTitle} — ${chapter.title}`,
      imageCaption: chapter.title,
      imageUrl: plateImage,
      dioramaUrl: plateImage,
      plates: [
        {
          plateNumberRoman: chapterRoman,
          plateLabel: `BÖLÜM ${chapterRoman} · SAYFA ${fIdx + 1}/${folios.length}`,
          title: chapter.title,
          illustrationPrompt: `${bookTitle} — ${chapter.title}`,
          imageUrl: plateImage,
        },
      ],
      dialogueLines,
    };
  });
}

export interface ParseEpubOptions {
  narratorId?: string;
  paletteKey?: string;
  multiVoiceDialogue?: boolean;
}

/**
 * Tarayıcıda tamamen çevrimdışı olarak .epub (veya .txt) dosyasını çözer ve
 * Sesli Kitap okuyucusunun `Storybook` yapısına dönüştürür.
 */
export async function parseBookFileToStorybook(
  file: File,
  options: ParseEpubOptions = {}
): Promise<Storybook> {
  const narratorId = options.narratorId || "Kore";
  const paletteKey = options.paletteKey || "regency";
  const palette = EDITION_PALETTES[paletteKey]?.palette || EDITION_PALETTES.regency.palette;
  const multiVoiceDialogue = options.multiVoiceDialogue ?? true;
  const narrator = getEmbeddedNarrator(narratorId);

  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith(".txt")) {
    return parsePlainTextBook(file, { narratorId, paletteKey, multiVoiceDialogue });
  }

  const buffer = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(buffer);

  // 1. Locate root OPF via META-INF/container.xml
  const containerFile = getZipFileCaseInsensitive(zip, "META-INF/container.xml");
  let opfPath = "";
  if (containerFile) {
    const containerXml = await containerFile.async("string");
    const containerDoc = new DOMParser().parseFromString(containerXml, "application/xml");
    const rootfileEl = containerDoc.querySelector("rootfile");
    opfPath = rootfileEl?.getAttribute("full-path") || "";
  }

  if (!opfPath) {
    // Fallback: search for any .opf file in the ZIP
    const opfEntry = Object.keys(zip.files).find((k) => k.toLowerCase().endsWith(".opf"));
    if (!opfEntry) {
      throw new Error("Geçerli bir EPUB paketi bulunamadı (content.opf eksik).");
    }
    opfPath = opfEntry;
  }

  const opfFile = getZipFileCaseInsensitive(zip, opfPath);
  if (!opfFile) {
    throw new Error(`EPUB paket dosyası okunamadı: ${opfPath}`);
  }

  const opfXml = await opfFile.async("string");
  const opfDoc = new DOMParser().parseFromString(opfXml, "application/xml");
  const opfDir = opfPath.includes("/") ? opfPath.slice(0, opfPath.lastIndexOf("/")) : "";

  // 2. Extract Metadata
  const getMetaText = (tagNames: string[]): string => {
    for (const tag of tagNames) {
      const el =
        opfDoc.getElementsByTagName(tag)[0] ||
        opfDoc.getElementsByTagName(`dc:${tag}`)[0] ||
        opfDoc.querySelector(tag);
      const val = cleanInlineText(el?.textContent || "");
      if (val) return val;
    }
    return "";
  };

  const fallbackBookTitle = file.name.replace(/\.(epub|txt)$/i, "").replace(/[_-]+/g, " ").trim();
  const title = getMetaText(["title"]) || fallbackBookTitle || "Adsız EPUB Kitap";
  const author = getMetaText(["creator"]) || "Bilinmeyen Yazar";
  const rawDate = getMetaText(["date"]);
  const yearMatch = /\b(1[0-9]{3}|20[0-9]{2})\b/.exec(rawDate);
  const year = yearMatch ? yearMatch[1] : String(new Date().getFullYear());
  const language = (getMetaText(["language"]) || "tr").toLowerCase();

  // 3. Build Manifest map (id -> { href, mediaType, properties })
  const manifestMap = new Map<string, { href: string; mediaType: string; properties: string }>();
  const manifestByHref = new Map<string, { id: string; mediaType: string; properties: string }>();

  const itemEls = Array.from(opfDoc.getElementsByTagName("item"));
  for (const item of itemEls) {
    const id = item.getAttribute("id") || "";
    const href = item.getAttribute("href") || "";
    const mediaType = item.getAttribute("media-type") || "";
    const properties = item.getAttribute("properties") || "";
    if (id && href) {
      manifestMap.set(id, { href, mediaType, properties });
      manifestByHref.set(resolveZipPath(opfDir, href).toLowerCase(), { id, mediaType, properties });
    }
  }

  // 4. Extract Cover Image if embedded inside EPUB
  let coverDataUrl = "";
  let coverHref = "";
  for (const [, info] of manifestMap.entries()) {
    if (info.properties.split(/\s+/).includes("cover-image")) {
      coverHref = info.href;
      break;
    }
  }
  if (!coverHref) {
    const metaCover = Array.from(opfDoc.getElementsByTagName("meta")).find(
      (m) => m.getAttribute("name") === "cover"
    );
    const coverId = metaCover?.getAttribute("content");
    if (coverId && manifestMap.has(coverId)) {
      coverHref = manifestMap.get(coverId)!.href;
    }
  }
  if (!coverHref) {
    for (const [id, info] of manifestMap.entries()) {
      if (
        info.mediaType.startsWith("image/") &&
        (id.toLowerCase().includes("cover") || info.href.toLowerCase().includes("cover"))
      ) {
        coverHref = info.href;
        break;
      }
    }
  }

  if (coverHref) {
    const coverPath = resolveZipPath(opfDir, coverHref);
    const coverZipEntry = getZipFileCaseInsensitive(zip, coverPath);
    if (coverZipEntry) {
      try {
        const base64 = await coverZipEntry.async("base64");
        const mime = guessMimeFromFilename(coverPath);
        coverDataUrl = `data:${mime};base64,${base64}`;
      } catch {
        coverDataUrl = "";
      }
    }
  }
  if (!coverDataUrl) {
    coverDataUrl = buildEpubCoverSvgDataUrl(title, author, palette);
  }

  // 5. Extract TOC Titles (EPUB3 nav.xhtml or EPUB2 toc.ncx)
  const tocTitlesByPath = new Map<string, string>();
  const navEntry = Array.from(manifestMap.values()).find((m) =>
    m.properties.split(/\s+/).includes("nav")
  );
  if (navEntry) {
    const navPath = resolveZipPath(opfDir, navEntry.href);
    const navDir = navPath.includes("/") ? navPath.slice(0, navPath.lastIndexOf("/")) : "";
    const navFile = getZipFileCaseInsensitive(zip, navPath);
    if (navFile) {
      const navHtml = await navFile.async("string");
      const navDoc = new DOMParser().parseFromString(navHtml, "text/html");
      navDoc.querySelectorAll("nav a[href]").forEach((a) => {
        const href = a.getAttribute("href") || "";
        const label = cleanInlineText(a.textContent || "");
        if (href && label) {
          const full = resolveZipPath(navDir, href).toLowerCase();
          if (!tocTitlesByPath.has(full)) tocTitlesByPath.set(full, label);
        }
      });
    }
  }
  if (tocTitlesByPath.size === 0) {
    const ncxEntry = Array.from(manifestMap.values()).find(
      (m) => m.mediaType === "application/x-dtbncx+xml" || m.href.toLowerCase().endsWith(".ncx")
    );
    if (ncxEntry) {
      const ncxPath = resolveZipPath(opfDir, ncxEntry.href);
      const ncxDir = ncxPath.includes("/") ? ncxPath.slice(0, ncxPath.lastIndexOf("/")) : "";
      const ncxFile = getZipFileCaseInsensitive(zip, ncxPath);
      if (ncxFile) {
        const ncxXml = await ncxFile.async("string");
        const ncxDoc = new DOMParser().parseFromString(ncxXml, "application/xml");
        Array.from(ncxDoc.getElementsByTagName("navPoint")).forEach((np) => {
          const label = cleanInlineText(
            np.getElementsByTagName("text")[0]?.textContent || ""
          );
          const src = np.getElementsByTagName("content")[0]?.getAttribute("src") || "";
          if (label && src) {
            const full = resolveZipPath(ncxDir, src).toLowerCase();
            if (!tocTitlesByPath.has(full)) tocTitlesByPath.set(full, label);
          }
        });
      }
    }
  }

  // 6. Read Spine Items in Exact Book Order
  const spineRefs = Array.from(opfDoc.getElementsByTagName("itemref"));
  const spinePaths: string[] = [];
  for (const ref of spineRefs) {
    const idref = ref.getAttribute("idref");
    if (!idref) continue;
    const item = manifestMap.get(idref);
    if (!item) continue;
    if (item.properties.split(/\s+/).includes("nav")) continue;
    const lowerHref = item.href.toLowerCase();
    if (lowerHref.includes("cover") && lowerHref.endsWith(".xhtml") && spineRefs.length > 2) {
      // Check if it has real prose; if very short it's just a cover wrapper
    }
    if (
      item.mediaType.includes("html") ||
      item.mediaType.includes("xml") ||
      /\.(x?html?|xml)$/i.test(item.href)
    ) {
      spinePaths.push(resolveZipPath(opfDir, item.href));
    }
  }

  // Fallback if spine was empty
  if (spinePaths.length === 0) {
    for (const [id, item] of manifestMap.entries()) {
      if (
        (item.mediaType.includes("html") || /\.(x?html?)$/i.test(item.href)) &&
        !id.toLowerCase().includes("nav")
      ) {
        spinePaths.push(resolveZipPath(opfDir, item.href));
      }
    }
  }

  const parsedChapters: ParsedChapterRaw[] = [];
  for (let i = 0; i < spinePaths.length; i++) {
    const fullPath = spinePaths[i];
    const zipEntry = getZipFileCaseInsensitive(zip, fullPath);
    if (!zipEntry) continue;
    const htmlStr = await zipEntry.async("string");
    const tocTitle = tocTitlesByPath.get(fullPath.toLowerCase());
    const fallbackTitle = tocTitle || `Bölüm ${parsedChapters.length + 1}`;
    const rawChapter = extractParagraphsFromXhtml(htmlStr, fallbackTitle);
    if (tocTitle && tocTitle.length <= 120) {
      rawChapter.title = tocTitle;
    }

    // Skip near-empty cover/copyright wrappers if there are plenty of chapters
    const charTotal = rawChapter.paragraphs.reduce((sum, p) => sum + p.length, 0);
    if (rawChapter.paragraphs.length === 0 || (charTotal < 25 && spinePaths.length > 2)) {
      continue;
    }

    parsedChapters.push(rawChapter);
  }

  if (parsedChapters.length === 0) {
    throw new Error("EPUB dosyasında okunabilir metin bölümü bulunamadı.");
  }

  // 7. Paginate Chapters into Folios
  const allPages: StorybookPage[] = [];
  for (let cIdx = 0; cIdx < parsedChapters.length; cIdx++) {
    const chapterFolios = paginateChapterIntoFolios(
      parsedChapters[cIdx],
      cIdx,
      allPages.length + 1,
      title,
      coverDataUrl,
      narrator.id,
      multiVoiceDialogue
    );
    allPages.push(...chapterFolios);
  }

  const characters: CharacterVoice[] = [
    {
      id: narrator.id.toLowerCase(),
      name: narrator.name,
      role: "Ana Anlatıcı (Çevrimdışı)",
      description: narrator.shortDescTr,
      voiceName: narrator.id,
      voiceStyle: narrator.labelTr,
    },
    ...(multiVoiceDialogue
      ? EMBEDDED_NARRATORS.filter((n) => n.id !== narrator.id)
          .slice(0, 6)
          .map((n) => ({
            id: n.id.toLowerCase(),
            name: n.name,
            role: n.roleTr,
            description: n.shortDescTr,
            voiceName: n.id,
            voiceStyle: n.labelTr,
          }))
      : []),
  ];

  return {
    id: `epub_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    roman: "EPUB",
    bookHeaderLeft: `${author.toUpperCase()}  ·  EPUB BASKISI`,
    year,
    genreFooterLeft: language.startsWith("tr") ? "TÜRKÇE EPUB SESLİ KİTAP" : "EPUB SESLİ KİTAP",
    settingFooterRight: `${parsedChapters.length} BÖLÜM  ·  ${allPages.length} FOLYO`,
    title,
    subtitle: parsedChapters[0]?.title || "Bölüm I",
    author,
    language,
    isEpub: true,
    fileName: file.name,
    chapterCount: parsedChapters.length,
    preferredNarrator: narrator.id,
    lastReadPageIdx: 0,
    lastReadLineIdx: 0,
    importedAt: Date.now(),
    palette,
    sourceType: "epub-import",
    visualStyle: "EPUB Kapak ve İllüstrasyon Baskısı",
    mood: "Çevrimdışı Türkçe Okuma",
    musicPrompt: "Acoustic chamber score",
    charSheetImageUrl: coverDataUrl,
    coverImagePrompt: title,
    coverImageUrl: coverDataUrl,
    coverImageDataUrl: coverDataUrl,
    titleCardEndSec: 1.8,
    modelsUsed: {
      orchestrator: "Çevrimdışı EPUB Ayrıştırıcı (JSZip)",
      cli: "Tarayıcı Yerel Okuma Motoru",
      writer: file.name,
      illustrator: "EPUB Gömülü Kapak",
      narrator: `Gömülü Çevrimdışı Anlatıcı (${narrator.id})`,
      composer: "Web Audio Oda Akustiği",
    },
    characters,
    pages: allPages,
  };
}

async function parsePlainTextBook(
  file: File,
  options: { narratorId: string; paletteKey: string; multiVoiceDialogue: boolean }
): Promise<Storybook> {
  const text = await file.text();
  const palette =
    EDITION_PALETTES[options.paletteKey]?.palette || EDITION_PALETTES.regency.palette;
  const narrator = getEmbeddedNarrator(options.narratorId);
  const title = file.name.replace(/\.txt$/i, "").replace(/[_-]+/g, " ").trim() || "Metin Kitap";
  const coverDataUrl = buildEpubCoverSvgDataUrl(title, "Yerel Metin Dosyası", palette);

  const paragraphs = text
    .split(/\r?\n\s*\r?\n/)
    .map((p) => cleanInlineText(p))
    .filter((p) => p.length >= 2);

  if (paragraphs.length === 0) {
    throw new Error("Dosyada okunabilir metin bulunamadı.");
  }

  // Group every ~18 paragraphs into a chapter
  const chapters: ParsedChapterRaw[] = [];
  const chunkSize = 18;
  for (let i = 0; i < paragraphs.length; i += chunkSize) {
    const slice = paragraphs.slice(i, i + chunkSize);
    chapters.push({
      title: `Bölüm ${chapters.length + 1}`,
      paragraphs: slice,
    });
  }

  const allPages: StorybookPage[] = [];
  for (let cIdx = 0; cIdx < chapters.length; cIdx++) {
    allPages.push(
      ...paginateChapterIntoFolios(
        chapters[cIdx],
        cIdx,
        allPages.length + 1,
        title,
        coverDataUrl,
        narrator.id,
        options.multiVoiceDialogue
      )
    );
  }

  return {
    id: `txt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    roman: "METİN",
    bookHeaderLeft: `YEREL KİTAP  ·  METİN BASKISI`,
    year: String(new Date().getFullYear()),
    genreFooterLeft: "TÜRKÇE SESLİ KİTAP",
    settingFooterRight: `${chapters.length} BÖLÜM  ·  ${allPages.length} FOLYO`,
    title,
    subtitle: "Bölüm I",
    author: "Yerel Belge",
    language: "tr",
    isEpub: true,
    fileName: file.name,
    chapterCount: chapters.length,
    preferredNarrator: narrator.id,
    lastReadPageIdx: 0,
    lastReadLineIdx: 0,
    importedAt: Date.now(),
    palette,
    sourceType: "epub-import",
    visualStyle: "Arşiv Kâğıdı Baskısı",
    mood: "Çevrimdışı Okuma",
    musicPrompt: "Acoustic chamber score",
    charSheetImageUrl: coverDataUrl,
    coverImagePrompt: title,
    coverImageUrl: coverDataUrl,
    coverImageDataUrl: coverDataUrl,
    titleCardEndSec: 1.8,
    modelsUsed: {
      orchestrator: "Çevrimdışı Metin Ayrıştırıcı",
      cli: "Tarayıcı Yerel Okuma Motoru",
      writer: file.name,
      illustrator: "Arşiv Kapak",
      narrator: `Gömülü Çevrimdışı Anlatıcı (${narrator.id})`,
      composer: "Web Audio Oda Akustiği",
    },
    characters: [
      {
        id: narrator.id.toLowerCase(),
        name: narrator.name,
        role: "Ana Anlatıcı (Çevrimdışı)",
        description: narrator.shortDescTr,
        voiceName: narrator.id,
        voiceStyle: narrator.labelTr,
      },
    ],
    pages: allPages,
  };
}
