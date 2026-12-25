/**
 * Gömülü Karakter ve Çevrimdışı Anlatıcı Motoru
 * --------------------------------------------
 * Uygulamada dinlenen klasik eserlerdeki tüm karakterleri (Mrs. Bennet, Mr. Bennet,
 * Sherlock Holmes, Dr. Watson, Alice, Beyaz Tavşan, Zaman Yolcusu, Filby, Psikolog,
 * Polly Teyze, Tom Sawyer ve tüm anlatıcılar + Zephyr) doğrudan uygulamaya gömer.
 *
 * - Dinle / Dene: Karakterin uygulamadaki gerçek stüdyo kaydından (ve çevrimdışı
 *   önbellekten) birebir ses kesitini çalar; çevrimdışı/önbelleksiz durumda ya da EPUB
 *   okumalarında karakterin özel Türkçe prosodi profili ile kesintisiz okur.
 */

export interface EmbeddedNarratorMasterClip {
  audioUrl: string;
  startSec: number;
  endSec: number;
  clipText: string;
}

export interface EmbeddedNarratorProfile {
  id: string;
  voiceId:
    | "Kore"
    | "Aoede"
    | "Charon"
    | "Fenrir"
    | "Orus"
    | "Leda"
    | "Puck"
    | "Zephyr"
    | "Iapetus";
  name: string;
  bookTitleTr: string;
  labelTr: string;
  shortDescTr: string;
  roleTr: string;
  genderHint: "female" | "male" | "neutral";
  pitch: number;
  rate: number;
  pauseMs: number;
  sampleLineTr: string;
  preferredSystemVoices: string[];
  accentToneHz: number;
  masterClip?: EmbeddedNarratorMasterClip;
}

const MASTER_URLS = {
  pride:
    "https://www.gstatic.com/aistudio/starter-apps/audio-storybooks/master/01_pride_and_prejudice.mp4",
  baskervilles:
    "https://www.gstatic.com/aistudio/starter-apps/audio-storybooks/master/02_hound_of_the_baskervilles.mp4",
  alice:
    "https://www.gstatic.com/aistudio/starter-apps/audio-storybooks/master/03_alice_in_wonderland.mp4",
  timemachine:
    "https://www.gstatic.com/aistudio/starter-apps/audio-storybooks/master/04_the_time_machine.mp4",
  tomsawyer:
    "https://www.gstatic.com/aistudio/starter-apps/audio-storybooks/master/05_tom_sawyer.mp4",
};

export const EMBEDDED_NARRATORS: EmbeddedNarratorProfile[] = [
  {
    id: "austen_narrator",
    voiceId: "Kore",
    name: "Austen Anlatıcısı",
    bookTitleTr: "Gurur ve Önyargı",
    labelTr: "Austen Anlatıcısı — Gurur ve Önyargı (Kore)",
    shortDescTr: "Duru, ölçülü ve ince alaylı Regency anlatıcısı",
    roleTr: "Gurur ve Önyargı · Anlatıcı",
    genderHint: "female",
    pitch: 1.0,
    rate: 0.96,
    pauseMs: 420,
    sampleLineTr:
      "Varlıklı bir bekâr erkeğin mutlaka bir eşe ihtiyacı olduğu, herkesçe kabul edilen bir gerçektir.",
    preferredSystemVoices: ["yelda", "emel", "filiz", "google türkçe", "turkish", "tr-tr"],
    accentToneHz: 293.66,
    masterClip: {
      audioUrl: MASTER_URLS.pride,
      startSec: 5.4,
      endSec: 14.51,
      clipText:
        "It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife.",
    },
  },
  {
    id: "mrs_bennet",
    voiceId: "Aoede",
    name: "Mrs. Bennet",
    bookTitleTr: "Gurur ve Önyargı",
    labelTr: "Mrs. Bennet — Gurur ve Önyargı (Aoede)",
    shortDescTr: "Heyecanlı, sıcakkanlı ve telaşlı hanımefendi",
    roleTr: "Gurur ve Önyargı · Mrs. Bennet",
    genderHint: "female",
    pitch: 1.12,
    rate: 1.03,
    pauseMs: 350,
    sampleLineTr:
      "Sevgili Bay Bennet, Netherfield Park’ın nihayet kiralandığını duydunuz mu?",
    preferredSystemVoices: ["yelda", "emel", "filiz", "seda", "google türkçe", "tr-tr"],
    accentToneHz: 329.63,
    masterClip: {
      audioUrl: MASTER_URLS.pride,
      startSec: 36.628,
      endSec: 40.604,
      clipText: "have you heard that Netherfield Park is let at last?",
    },
  },
  {
    id: "mr_bennet",
    voiceId: "Charon",
    name: "Mr. Bennet",
    bookTitleTr: "Gurur ve Önyargı",
    labelTr: "Mr. Bennet — Gurur ve Önyargı (Charon)",
    shortDescTr: "Ağırbaşlı, nüktedan ve sakin derin bariton",
    roleTr: "Gurur ve Önyargı · Mr. Bennet",
    genderHint: "male",
    pitch: 0.78,
    rate: 0.91,
    pauseMs: 460,
    sampleLineTr: "Bana anlatmak istiyorsun, benim de dinlemeye hiç itirazım yok.",
    preferredSystemVoices: ["cem", "tolga", "ahmet", "mehmet", "okan", "tr-tr"],
    accentToneHz: 196.0,
    masterClip: {
      audioUrl: MASTER_URLS.pride,
      startSec: 58.085,
      endSec: 61.94,
      clipText: "You want to tell me, and I have no objection to hearing it.",
    },
  },
  {
    id: "sherlock_holmes",
    voiceId: "Orus",
    name: "Sherlock Holmes",
    bookTitleTr: "Baskerville’lerin Köpeği",
    labelTr: "Sherlock Holmes — Baskerville’ler (Orus)",
    shortDescTr: "Keskin zekâlı, çözümleyici ve net dedektif sesi",
    roleTr: "Baskerville’ler · Dedektif",
    genderHint: "male",
    pitch: 0.93,
    rate: 1.0,
    pauseMs: 380,
    sampleLineTr:
      "Karşımda iyi parlatılmış gümüş bir kahve ibriği duruyor Watson; yansımasından her ayrıntıyı gördüm.",
    preferredSystemVoices: ["tolga", "cem", "ahmet", "microsoft ahmet", "tr-tr"],
    accentToneHz: 246.94,
    masterClip: {
      audioUrl: MASTER_URLS.baskervilles,
      startSec: 58.029,
      endSec: 65.4,
      clipText:
        "I have, at least, a well-polished, silver-plated coffee-pot in front of me.",
    },
  },
  {
    id: "dr_watson",
    voiceId: "Fenrir",
    name: "Dr. John Watson",
    bookTitleTr: "Baskerville’lerin Köpeği",
    labelTr: "Dr. John Watson — Baskerville’ler (Fenrir)",
    shortDescTr: "Samimi, güven veren ve gözlemci doktor sesi",
    roleTr: "Baskerville’ler · Dr. Watson",
    genderHint: "male",
    pitch: 0.87,
    rate: 0.95,
    pauseMs: 410,
    sampleLineTr:
      "Ne yaptığımı nasıl bildiniz Holmes? Sanki ensenizde de gözleriniz var.",
    preferredSystemVoices: ["cem", "ahmet", "tolga", "yusuf", "tr-tr"],
    accentToneHz: 220.0,
    masterClip: {
      audioUrl: MASTER_URLS.baskervilles,
      startSec: 52.804,
      endSec: 57.65,
      clipText:
        "How did you know what I was doing? I believe you have eyes in the back of your head.",
    },
  },
  {
    id: "alice",
    voiceId: "Leda",
    name: "Alice",
    bookTitleTr: "Alice Harikalar Diyarında",
    labelTr: "Alice — Harikalar Diyarı (Leda)",
    shortDescTr: "Meraklı, zarif ve hayal gücü yüksek genç kahraman",
    roleTr: "Harikalar Diyarı · Alice",
    genderHint: "female",
    pitch: 1.16,
    rate: 1.01,
    pauseMs: 350,
    sampleLineTr: "Resimleri ve konuşmaları olmayan bir kitap ne işe yarar ki?",
    preferredSystemVoices: ["emel", "yelda", "filiz", "google türkçe", "tr-tr"],
    accentToneHz: 349.23,
    masterClip: {
      audioUrl: MASTER_URLS.alice,
      startSec: 21.06,
      endSec: 28.361,
      clipText: "and what is the use of a book, thought Alice, without pictures or conversations?",
    },
  },
  {
    id: "white_rabbit",
    voiceId: "Puck",
    name: "Beyaz Tavşan",
    bookTitleTr: "Alice Harikalar Diyarında",
    labelTr: "Beyaz Tavşan — Harikalar Diyarı (Puck)",
    shortDescTr: "Telaşlı, kıvrak ve aceleci hikâye karakteri",
    roleTr: "Harikalar Diyarı · Tavşan",
    genderHint: "male",
    pitch: 1.2,
    rate: 1.09,
    pauseMs: 300,
    sampleLineTr: "Aman Tanrım! Aman Tanrım! Çok geç kalacağım!",
    preferredSystemVoices: ["tolga", "cem", "ahmet", "tr-tr"],
    accentToneHz: 369.99,
    masterClip: {
      audioUrl: MASTER_URLS.alice,
      startSec: 59.806,
      endSec: 61.881,
      clipText: "Oh dear! Oh dear! I shall be late!",
    },
  },
  {
    id: "carroll_narrator",
    voiceId: "Kore",
    name: "Carroll Anlatıcısı",
    bookTitleTr: "Alice Harikalar Diyarında",
    labelTr: "Carroll Anlatıcısı — Harikalar Diyarı (Kore)",
    shortDescTr: "Sıcak, masalsı ve berrak klasik anlatıcı",
    roleTr: "Harikalar Diyarı · Anlatıcı",
    genderHint: "female",
    pitch: 1.02,
    rate: 0.96,
    pauseMs: 410,
    sampleLineTr:
      "Alice, nehir kıyısında ablasının yanında boş oturmaktan iyice sıkılmaya başlamıştı.",
    preferredSystemVoices: ["yelda", "emel", "filiz", "tr-tr"],
    accentToneHz: 302.0,
    masterClip: {
      audioUrl: MASTER_URLS.alice,
      startSec: 5.4,
      endSec: 13.8,
      clipText: "Alice was beginning to get very tired of sitting by her sister on the bank.",
    },
  },
  {
    id: "time_traveller",
    voiceId: "Orus",
    name: "Zaman Yolcusu",
    bookTitleTr: "Zaman Makinesi",
    labelTr: "Zaman Yolcusu — Zaman Makinesi (Orus)",
    shortDescTr: "İnançlı, kararlı ve etkileyici bilim insanı",
    roleTr: "Zaman Makinesi · Bilgin",
    genderHint: "male",
    pitch: 0.95,
    rate: 0.99,
    pauseMs: 390,
    sampleLineTr:
      "Beni dikkatle dinlemelisiniz; hemen herkesin doğru sandığı birkaç fikri çürütmek zorundayım.",
    preferredSystemVoices: ["tolga", "cem", "ahmet", "tr-tr"],
    accentToneHz: 254.0,
    masterClip: {
      audioUrl: MASTER_URLS.timemachine,
      startSec: 36.537,
      endSec: 44.2,
      clipText:
        "You must follow me carefully. I shall have to controvert one or two ideas that are almost universally accepted.",
    },
  },
  {
    id: "filby",
    voiceId: "Iapetus",
    name: "Filby",
    bookTitleTr: "Zaman Makinesi",
    labelTr: "Filby — Zaman Makinesi (Iapetus)",
    shortDescTr: "Sorgulayıcı, tok ve tartışmacı karakter",
    roleTr: "Zaman Makinesi · Filby",
    genderHint: "male",
    pitch: 0.84,
    rate: 0.91,
    pauseMs: 470,
    sampleLineTr:
      "Başlangıç için bizden kabul etmemizi istediğiniz şey biraz fazla büyük değil mi?",
    preferredSystemVoices: ["ahmet", "cem", "tolga", "tr-tr"],
    accentToneHz: 207.65,
    masterClip: {
      audioUrl: MASTER_URLS.timemachine,
      startSec: 48.969,
      endSec: 53.293,
      clipText: "Is not that rather a large thing to expect us to begin upon?",
    },
  },
  {
    id: "psychologist",
    voiceId: "Charon",
    name: "Psikolog",
    bookTitleTr: "Zaman Makinesi",
    labelTr: "Psikolog — Zaman Makinesi (Charon)",
    shortDescTr: "Ölçülü, sakin ve akademik ton",
    roleTr: "Zaman Makinesi · Psikolog",
    genderHint: "male",
    pitch: 0.81,
    rate: 0.93,
    pauseMs: 440,
    sampleLineTr: "Pekâlâ, burası gayet makul ve anlaşılır görünüyor.",
    preferredSystemVoices: ["cem", "ahmet", "tolga", "tr-tr"],
    accentToneHz: 188.0,
    masterClip: {
      audioUrl: MASTER_URLS.timemachine,
      startSec: 72.435,
      endSec: 74.055,
      clipText: "That is all right,",
    },
  },
  {
    id: "wells_narrator",
    voiceId: "Fenrir",
    name: "Hillyer Anlatıcısı",
    bookTitleTr: "Zaman Makinesi",
    labelTr: "Hillyer Anlatıcısı — Zaman Makinesi (Fenrir)",
    shortDescTr: "Düşünceli, ağırbaşlı Viktorya dönemi anlatıcısı",
    roleTr: "Zaman Makinesi · Anlatıcı",
    genderHint: "male",
    pitch: 0.89,
    rate: 0.94,
    pauseMs: 430,
    sampleLineTr:
      "Zaman Yolcusu, şöminenin sıcak ışığında bizlere şaşırtıcı bir kuramı anlatıyordu.",
    preferredSystemVoices: ["cem", "ahmet", "tolga", "tr-tr"],
    accentToneHz: 214.0,
    masterClip: {
      audioUrl: MASTER_URLS.timemachine,
      startSec: 5.4,
      endSec: 13.5,
      clipText:
        "The Time Traveller (for so it will be convenient to speak of him) was expounding a recondite matter to us.",
    },
  },
  {
    id: "aunt_polly",
    voiceId: "Aoede",
    name: "Polly Teyze",
    bookTitleTr: "Tom Sawyer",
    labelTr: "Polly Teyze — Tom Sawyer (Aoede)",
    shortDescTr: "Şefkatli ama otoriter, canlı teyze sesi",
    roleTr: "Tom Sawyer · Polly Teyze",
    genderHint: "female",
    pitch: 1.07,
    rate: 1.0,
    pauseMs: 360,
    sampleLineTr: "İşte! Kileri düşünmeliydim. Orada ne işler çeviriyordun bakayım?",
    preferredSystemVoices: ["yelda", "emel", "filiz", "tr-tr"],
    accentToneHz: 334.0,
    masterClip: {
      audioUrl: MASTER_URLS.tomsawyer,
      startSec: 48.838,
      endSec: 53.161,
      clipText: "There! I might 'a' thought of that closet. What you been doing in there?",
    },
  },
  {
    id: "tom_sawyer",
    voiceId: "Puck",
    name: "Tom Sawyer",
    bookTitleTr: "Tom Sawyer",
    labelTr: "Tom Sawyer — Tom Sawyer (Puck)",
    shortDescTr: "Muzip, enerjik ve genç çocuk kahraman",
    roleTr: "Tom Sawyer · Başkahraman",
    genderHint: "male",
    pitch: 1.18,
    rate: 1.08,
    pauseMs: 310,
    sampleLineTr: "Bilmiyorum teyzeciğim... Arkana baksana!",
    preferredSystemVoices: ["tolga", "cem", "ahmet", "tr-tr"],
    accentToneHz: 378.0,
    masterClip: {
      audioUrl: MASTER_URLS.tomsawyer,
      startSec: 60.618,
      endSec: 62.498,
      clipText: "I don't know, aunt.",
    },
  },
  {
    id: "twain_narrator",
    voiceId: "Charon",
    name: "Twain Anlatıcısı",
    bookTitleTr: "Tom Sawyer",
    labelTr: "Twain Anlatıcısı — Tom Sawyer (Charon)",
    shortDescTr: "Sıcak, esprili ve olgun hikâyeci sesi",
    roleTr: "Tom Sawyer · Anlatıcı",
    genderHint: "male",
    pitch: 0.8,
    rate: 0.93,
    pauseMs: 450,
    sampleLineTr: "Değnek havada asılı kaldı; tehlike artık kapıya dayanmıştı.",
    preferredSystemVoices: ["cem", "tolga", "ahmet", "tr-tr"],
    accentToneHz: 192.0,
    masterClip: {
      audioUrl: MASTER_URLS.tomsawyer,
      startSec: 74.702,
      endSec: 79.991,
      clipText: "The switch hovered in the air—the peril was desperate—",
    },
  },
  {
    id: "zephyr",
    voiceId: "Zephyr",
    name: "Zephyr",
    bookTitleTr: "Şiirsel Anlatım",
    labelTr: "Zephyr — Şiirsel ve Akıcı Anlatım",
    shortDescTr: "Melodik, yumuşak ve dingin şiirsel ses",
    roleTr: "Klasik Seçki · Şiirsel Ses",
    genderHint: "female",
    pitch: 1.04,
    rate: 0.94,
    pauseMs: 440,
    sampleLineTr:
      "Rüzgâr yaprakların arasından geçerken, unutulmuş bir şarkının ilk mısraını fısıldar gibiydi.",
    preferredSystemVoices: ["yelda", "emel", "filiz", "tr-tr"],
    accentToneHz: 311.13,
  },
];

// Hızlı erişim: karakter id, Gemini voiceId veya karakter adına göre eşleşme
const NARRATOR_MAP = new Map<string, EmbeddedNarratorProfile>();
for (const n of EMBEDDED_NARRATORS) {
  NARRATOR_MAP.set(n.id.toLowerCase(), n);
  NARRATOR_MAP.set(n.name.toLowerCase(), n);
}
for (const n of EMBEDDED_NARRATORS) {
  const voiceKey = n.voiceId.toLowerCase();
  if (!NARRATOR_MAP.has(voiceKey)) {
    NARRATOR_MAP.set(voiceKey, n);
  }
}

export function getEmbeddedNarrator(id?: string): EmbeddedNarratorProfile {
  if (!id) return EMBEDDED_NARRATORS[0];
  const key = id.trim().toLowerCase();
  if (NARRATOR_MAP.has(key)) return NARRATOR_MAP.get(key)!;
  // Partial match (e.g. "Dr. Watson (narrator)" -> dr_watson)
  for (const n of EMBEDDED_NARRATORS) {
    if (key.includes(n.name.toLowerCase()) || n.name.toLowerCase().includes(key)) {
      return n;
    }
  }
  return EMBEDDED_NARRATORS[0];
}

// ============================================================================
// TÜRKÇE METİN VE SAYI NORMALİZASYON MOTORU (ÇEVRİMDIŞI OKUMA NETLİĞİ İÇİN)
// ============================================================================

const ONES_TR = ["", "bir", "iki", "üç", "dört", "beş", "altı", "yedi", "sekiz", "dokuz"];
const TENS_TR = ["", "on", "yirmi", "otuz", "kırk", "elli", "altmış", "yetmiş", "seksen", "doksan"];

export function numberToTurkishWords(num: number): string {
  if (!Number.isFinite(num)) return String(num);
  if (num < 0) return `eksi ${numberToTurkishWords(Math.abs(num))}`;
  const n = Math.floor(num);
  if (n === 0) return "sıfır";
  if (n >= 1000000) return String(n);

  const parts: string[] = [];
  const thousands = Math.floor(n / 1000);
  const rem = n % 1000;

  if (thousands > 0) {
    if (thousands === 1) parts.push("bin");
    else parts.push(`${numberToTurkishWords(thousands)} bin`);
  }

  const hundreds = Math.floor(rem / 100);
  const tens = Math.floor((rem % 100) / 10);
  const ones = rem % 10;

  if (hundreds > 0) {
    parts.push(hundreds === 1 ? "yüz" : `${ONES_TR[hundreds]} yüz`);
  }
  if (tens > 0) parts.push(TENS_TR[tens]);
  if (ones > 0) parts.push(ONES_TR[ones]);

  return parts.join(" ").trim();
}

const ROMAN_ORDINAL_TR: Record<string, string> = {
  I: "Birinci",
  II: "İkinci",
  III: "Üçüncü",
  IV: "Dördüncü",
  V: "Beşinci",
  VI: "Altıncı",
  VII: "Yedinci",
  VIII: "Sekizinci",
  IX: "Dokuzuncu",
  X: "Onuncu",
  XI: "On Birinci",
  XII: "On İkinci",
  XIII: "On Üçüncü",
  XIV: "On Dördüncü",
  XV: "On Beşinci",
  XVI: "On Altıncı",
  XVII: "On Yedinci",
  XVIII: "On Sekizinci",
  XIX: "On Dokuzuncu",
  XX: "Yirminci",
};

const TURKISH_ABBREV_RULES: Array<[RegExp, string]> = [
  [/\bDr\./g, "Doktor"],
  [/\bProf\./g, "Profesör"],
  [/\bDoç\./g, "Doçent"],
  [/\bYrd\./g, "Yardımcı"],
  [/\bAv\./g, "Avukat"],
  [/\bAlb\./g, "Albay"],
  [/\bYzb\./g, "Yüzbaşı"],
  [/\bBnb\./g, "Binbaşı"],
  [/\bHz\./g, "Hazreti"],
  [/\bSt\./g, "Saint"],
  [/\bMr\./g, "Mister"],
  [/\bMrs\./g, "Missis"],
  [/\bvb\./gi, "ve benzeri"],
  [/\bvs\./gi, "vesaire"],
  [/\bbkz\./gi, "bakınız"],
  [/\byy\./gi, "yüzyıl"],
  [/\bs\.\s*(\d+)/gi, "sayfa $1"],
  [/\bsf\.\s*(\d+)/gi, "sayfa $1"],
  [/\bM\.Ö\./g, "Milattan Önce"],
  [/\bM\.S\./g, "Milattan Sonra"],
  [/\bT\.C\./g, "Türkiye Cumhuriyeti"],
];

export function normalizeTurkishForSpeech(rawText: string): string {
  let text = String(rawText || "")
    .replace(/\u00AD/g, "")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/\[\d+\]/g, "")
    .replace(/\*+/g, " ")
    .replace(/[“”"«»]/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!text) return "";

  for (const [pattern, replacement] of TURKISH_ABBREV_RULES) {
    text = text.replace(pattern, replacement);
  }

  text = text.replace(
    /\b(Bölüm|Kısım|Fasıl|Cilt|Perde|Sahne)\s+(XX|XIX|XVIII|XVII|XVI|XV|XIV|XIII|XII|XI|X|IX|VIII|VII|VI|V|IV|III|II|I)\b/gi,
    (_, prefix, rom) => {
      const ord = ROMAN_ORDINAL_TR[rom.toUpperCase()];
      return ord ? `${ord} ${prefix}` : `${prefix} ${rom}`;
    }
  );
  text = text.replace(
    /^(XX|XIX|XVIII|XVII|XVI|XV|XIV|XIII|XII|XI|X|IX|VIII|VII|VI|V|IV|III|II|I)\.\s+/g,
    (_, rom) => {
      const ord = ROMAN_ORDINAL_TR[rom.toUpperCase()];
      return ord ? `${ord}. ` : `${rom}. `;
    }
  );

  text = text.replace(/%\s*(\d+)/g, (_, numStr) => {
    const n = parseInt(numStr, 10);
    return Number.isFinite(n) && n < 10000 ? `yüzde ${numberToTurkishWords(n)}` : `yüzde ${numStr}`;
  });

  text = text.replace(/\b(\d{1,4})\b/g, (match, numStr) => {
    const n = parseInt(numStr, 10);
    if (!Number.isFinite(n)) return match;
    return numberToTurkishWords(n);
  });

  text = text.replace(/^[—–-]\s*/, "");
  text = text.replace(/\s+[—–-]\s+/g, ", ");

  return text.replace(/\s+/g, " ").trim();
}

export function splitTurkishSpeechChunks(normalizedText: string, maxChunkChars = 210): string[] {
  const clean = normalizedText.trim();
  if (!clean) return [];
  if (clean.length <= maxChunkChars) return [clean];

  const sentences = clean
    .split(/(?<=[.!?…:;])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = "";

  for (const sentence of sentences) {
    if (sentence.length > maxChunkChars) {
      if (current) {
        chunks.push(current);
        current = "";
      }
      const clauses = sentence.split(/(?<=,)\s+/);
      let sub = "";
      for (const clause of clauses) {
        if ((sub + " " + clause).trim().length <= maxChunkChars) {
          sub = (sub ? sub + " " : "") + clause;
        } else {
          if (sub) chunks.push(sub);
          if (clause.length <= maxChunkChars) {
            sub = clause;
          } else {
            const words = clause.split(/\s+/);
            let wBuf = "";
            for (const w of words) {
              if ((wBuf + " " + w).trim().length <= maxChunkChars) {
                wBuf = (wBuf ? wBuf + " " : "") + w;
              } else {
                if (wBuf) chunks.push(wBuf);
                wBuf = w;
              }
            }
            sub = wBuf;
          }
        }
      }
      if (sub) chunks.push(sub);
    } else if ((current + " " + sentence).trim().length <= maxChunkChars) {
      current = (current ? current + " " : "") + sentence;
    } else {
      if (current) chunks.push(current);
      current = sentence;
    }
  }
  if (current) chunks.push(current);

  return chunks;
}

// ============================================================================
// YEREL SES (OS SPEECHSYNTHESIS) SEÇİMİ VE ÇEVRİMDIŞI SES YEDEK MOTORU
// ============================================================================

export function getAvailableSystemVoices(): SpeechSynthesisVoice[] {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return [];
  try {
    return window.speechSynthesis.getVoices() || [];
  } catch {
    return [];
  }
}

export function getTurkishSystemVoices(): SpeechSynthesisVoice[] {
  const all = getAvailableSystemVoices();
  return all.filter((v) => {
    const lang = (v.lang || "").toLowerCase();
    const name = (v.name || "").toLowerCase();
    return lang.startsWith("tr") || name.includes("turkish") || name.includes("türkçe");
  });
}

export function pickSystemVoiceForNarrator(
  narrator: EmbeddedNarratorProfile
): SpeechSynthesisVoice | null {
  const allVoices = getAvailableSystemVoices();
  if (allVoices.length === 0) return null;

  const trVoices = getTurkishSystemVoices();
  const pool = trVoices.length > 0 ? trVoices : allVoices;

  for (const hint of narrator.preferredSystemVoices) {
    const match = pool.find((v) => v.name.toLowerCase().includes(hint));
    if (match) return match;
  }

  if (trVoices.length > 1) {
    const idx = EMBEDDED_NARRATORS.findIndex((n) => n.id === narrator.id);
    return trVoices[Math.max(0, idx) % trVoices.length];
  }

  return trVoices[0] || pool[0] || null;
}

// ============================================================================
// ÇEVRİMDIŞI WEB AUDIO ODA MÜZİĞİ & PROSODİ YEDEK SENTEZLEYİCİ
// ============================================================================

class OfflineChamberAudioEngine {
  private ctx: AudioContext | null = null;
  private musicGain: GainNode | null = null;
  private musicNodes: AudioNode[] = [];
  private isMusicRunning = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  startChamberPad(_volume = 0.06): void {
    // No background noise/humming
  }

  stopChamberPad(): void {
    // No-op
  }

  playSoftNarratorCue(narrator: EmbeddedNarratorProfile): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(narrator.accentToneHz, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.035, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.35);
    } catch {}
  }
}

export const offlineChamberAudio = new OfflineChamberAudioEngine();

// ============================================================================
// ÇEVRİMDIŞI KONUŞMA VE GERÇEK KARAKTER KESİT OYNATICISI
// ============================================================================

export interface SpeakOfflineTurnOptions {
  text: string;
  narratorId?: string;
  speedMultiplier?: number;
  pitchOffset?: number;
  onStart?: () => void;
  onEnd?: () => void;
  onFallbackMode?: (reason: string) => void;
}

function getPreviewAudioEl(): HTMLAudioElement | null {
  if (typeof window === "undefined" || typeof Audio === "undefined") return null;
  const w = window as any;
  if (!w.__characterPreviewAudioEl) {
    const el = new Audio();
    el.preload = "auto";
    w.__characterPreviewAudioEl = el;
  }
  return w.__characterPreviewAudioEl;
}

class OfflineSpeechController {
  private activeToken = 0;
  private keepAliveTimer: number | null = null;
  private fallbackTimer: number | null = null;
  private clipCheckTimer: number | null = null;

  stop(): void {
    this.activeToken++;
    if (this.keepAliveTimer !== null) {
      window.clearInterval(this.keepAliveTimer);
      this.keepAliveTimer = null;
    }
    if (this.fallbackTimer !== null) {
      window.clearTimeout(this.fallbackTimer);
      this.fallbackTimer = null;
    }
    if (this.clipCheckTimer !== null) {
      window.clearInterval(this.clipCheckTimer);
      this.clipCheckTimer = null;
    }
    const previewEl = getPreviewAudioEl();
    if (previewEl) {
      try {
        previewEl.pause();
      } catch {}
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
  }

  speakTurn(opts: SpeakOfflineTurnOptions): void {
    this.stop();
    const token = this.activeToken;
    const narrator = getEmbeddedNarrator(opts.narratorId);
    const normalized = normalizeTurkishForSpeech(opts.text);
    const chunks = splitTurkishSpeechChunks(normalized, 210);

    if (chunks.length === 0) {
      opts.onEnd?.();
      return;
    }

    const speedMult = Math.max(0.65, Math.min(1.65, opts.speedMultiplier ?? 1.0));
    const finalRate = Math.max(0.55, Math.min(1.85, narrator.rate * speedMult));
    const finalPitch = Math.max(0.5, Math.min(1.9, narrator.pitch + (opts.pitchOffset ?? 0)));

    const hasSpeechApi =
      typeof window !== "undefined" &&
      "speechSynthesis" in window &&
      typeof SpeechSynthesisUtterance !== "undefined";

    const voices = hasSpeechApi ? getAvailableSystemVoices() : [];

    if (hasSpeechApi) {
      try {
        window.speechSynthesis.cancel();
      } catch {}

      const selectedVoice = pickSystemVoiceForNarrator(narrator);
      let chunkIdx = 0;
      let startedNotified = false;

      this.keepAliveTimer = window.setInterval(() => {
        if (this.activeToken !== token) return;
        try {
          if (window.speechSynthesis.speaking && window.speechSynthesis.paused) {
            window.speechSynthesis.resume();
          }
        } catch {}
      }, 3000);

      const speakNextChunk = () => {
        if (this.activeToken !== token) return;
        if (chunkIdx >= chunks.length) {
          if (this.keepAliveTimer !== null) {
            window.clearInterval(this.keepAliveTimer);
            this.keepAliveTimer = null;
          }
          this.fallbackTimer = window.setTimeout(() => {
            if (this.activeToken === token) {
              opts.onEnd?.();
            }
          }, Math.max(150, narrator.pauseMs));
          return;
        }

        const chunkText = chunks[chunkIdx++];
        const utter = new SpeechSynthesisUtterance(chunkText);
        utter.lang = "tr-TR";
        if (selectedVoice) {
          utter.voice = selectedVoice;
        }
        utter.rate = finalRate;
        utter.pitch = finalPitch;
        utter.volume = 1.0;

        let chunkSettled = false;

        if (!startedNotified) {
          startedNotified = true;
          opts.onStart?.();
        }

        const advance = () => {
          if (this.activeToken !== token || chunkSettled) return;
          chunkSettled = true;
          speakNextChunk();
        };

        utter.onstart = () => {
          if (this.activeToken !== token) return;
          if (!startedNotified) {
            startedNotified = true;
            opts.onStart?.();
          }
        };

        utter.onend = advance;
        utter.onerror = advance;

        // Fallback watchdog per chunk in case browser utterance events fail to fire
        const chunkTimeoutMs = Math.max(2500, Math.round((chunkText.length / (10 * finalRate)) * 1000) + 2000);
        const chunkFallbackId = window.setTimeout(advance, chunkTimeoutMs);

        const origOnEnd = utter.onend;
        utter.onend = (e) => {
          window.clearTimeout(chunkFallbackId);
          if (origOnEnd) origOnEnd.call(utter, e);
        };
        const origOnError = utter.onerror;
        utter.onerror = (e) => {
          window.clearTimeout(chunkFallbackId);
          if (origOnError) origOnError.call(utter, e);
        };

        try {
          window.speechSynthesis.speak(utter);
        } catch {
          window.clearTimeout(chunkFallbackId);
          advance();
        }
      };

      window.setTimeout(speakNextChunk, 80);
      return;
    }

    opts.onStart?.();
    const totalMs = Math.max(2000, Math.round((normalized.length / (14 * finalRate)) * 1000));
    this.fallbackTimer = window.setTimeout(() => {
      if (this.activeToken === token) {
        opts.onEnd?.();
      }
    }, totalMs);
  }

  /**
   * Seçili karakterin uygulamadaki gerçek ses kesitini (startSec..endSec) çalar;
   * çevrimdışı/erişilemezse yerleşik Türkçe ses profiline geçer.
   */
  previewCharacter(
    narratorId: string,
    speedMultiplier = 1.0,
    onEnd?: () => void
  ): void {
    this.stop();
    const token = this.activeToken;
    const narrator = getEmbeddedNarrator(narratorId);
    const clip = narrator.masterClip;
    const previewEl = getPreviewAudioEl();

    if (clip && previewEl) {
      let settled = false;
      const fallbackToSpeech = () => {
        if (this.activeToken !== token || settled) return;
        settled = true;
        if (this.clipCheckTimer !== null) {
          window.clearInterval(this.clipCheckTimer);
          this.clipCheckTimer = null;
        }
        this.speakTurn({
          text: narrator.sampleLineTr,
          narratorId: narrator.id,
          speedMultiplier,
          onEnd,
        });
      };

      const startPlayback = () => {
        if (this.activeToken !== token || settled) return;
        try {
          previewEl.currentTime = clip.startSec;
          previewEl.playbackRate = Math.max(0.7, Math.min(1.5, speedMultiplier));
          previewEl.volume = 1.0;
          const p = previewEl.play();
          if (p && typeof p.catch === "function") {
            p.catch(fallbackToSpeech);
          }
          this.clipCheckTimer = window.setInterval(() => {
            if (this.activeToken !== token) {
              if (this.clipCheckTimer !== null) {
                window.clearInterval(this.clipCheckTimer);
                this.clipCheckTimer = null;
              }
              return;
            }
            if (previewEl.currentTime >= clip.endSec || previewEl.ended) {
              settled = true;
              try {
                previewEl.pause();
              } catch {}
              if (this.clipCheckTimer !== null) {
                window.clearInterval(this.clipCheckTimer);
                this.clipCheckTimer = null;
              }
              onEnd?.();
            }
          }, 80);
        } catch {
          fallbackToSpeech();
        }
      };

      previewEl.onerror = fallbackToSpeech;
      if (previewEl.getAttribute("data-clip-src") !== clip.audioUrl) {
        previewEl.src = clip.audioUrl;
        previewEl.setAttribute("data-clip-src", clip.audioUrl);
        previewEl.onloadedmetadata = startPlayback;
        previewEl.load();
      } else if (previewEl.readyState >= 1) {
        startPlayback();
      } else {
        previewEl.onloadedmetadata = startPlayback;
      }

      // Safety fallback if network stalls > 3.5s
      this.fallbackTimer = window.setTimeout(() => {
        if (
          this.activeToken === token &&
          !settled &&
          (previewEl.paused || previewEl.readyState < 2)
        ) {
          fallbackToSpeech();
        }
      }, 3500);
      return;
    }

    this.speakTurn({
      text: narrator.sampleLineTr,
      narratorId: narrator.id,
      speedMultiplier,
      onEnd,
    });
  }

  previewNarrator(narratorId: string, speedMultiplier = 1.0, onEnd?: () => void): void {
    this.previewCharacter(narratorId, speedMultiplier, onEnd);
  }
}

export const offlineSpeechController = new OfflineSpeechController();
