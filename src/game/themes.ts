/**
 * Dokunsal Atölye Tasarım Sistemi — 11 Stüdyo Teması, 10 Malzeme Koleksiyonu,
 * Ahenk eşleşme matrisi, semantik tokenlar ve deterministik mulberry32 PRNG.
 */

export type WoodThemeId =
  | 'birch'
  | 'walnut'
  | 'olive'
  | 'pomegranate'
  | 'carrara'
  | 'cedar'
  | 'night'
  | 'velvet'
  | 'slate'
  | 'obsidian'
  | 'sapphire';

export type MaterialPaletteId =
  | 'natural'
  | 'classic'
  | 'marble'
  | 'iznik'
  | 'sunset'
  | 'magma'
  | 'stained'
  | 'metallic'
  | 'pastel'
  | 'marshmallow';

export type SoundProfileId = 'wood' | 'marble' | 'wind' | 'crystal' | 'bamboo' | 'brass';

export type MaterialWeight = 'light' | 'medium' | 'dark';

export interface AcousticTuning {
  pitch: number;
  decay: number;
  knock: number;
}

export interface StudioTheme {
  id: WoodThemeId;
  name: string;
  region: string;
  motif: string;
  isDark: boolean;
  studioBg: string;
  glowWarm: string;
  glowFill: string;
  textPrimary: string;
  textMuted: string;
  panelBg: string;
  panelSurface: string;
  panelWell: string;
  panelBorder: string;
  chassisFrom: string;
  chassisVia: string;
  chassisTo: string;
  chassisBorder: string;
  cavityBg: string;
  cavityBorder: string;
  socketBg: string;
  socketHoverBg: string;
  silhouetteFill: string;
  silhouetteStroke: string;
  sliderFrom: string;
  sliderVia: string;
  sliderTo: string;
  grainStroke: string;
  swatchPrimary: string;
  swatchAccent: string;
  accentColor: string;
  acoustic: AcousticTuning;
}

export interface DerivedPieceTone {
  name: string;
  weight: MaterialWeight;
  fill: string;
  fillMid: string;
  highlight: string;
  edge: string;
  stroke: string;
  inkOnPiece: string;
}

export interface MaterialCollection {
  id: MaterialPaletteId;
  name: string;
  patternMode: MaterialPaletteId;
  swatchA: string;
  swatchB: string;
  recommendedTheme: WoodThemeId;
  recommendedSound: SoundProfileId;
  altTheme: WoodThemeId;
  altSound: SoundProfileId;
  tiers: readonly [string, string, string, string, string, string];
}

export const DEFAULT_WOOD_THEME: WoodThemeId = 'sapphire';
export const DEFAULT_MATERIAL_PALETTE: MaterialPaletteId = 'iznik';
export const DEFAULT_SOUND_PROFILE: SoundProfileId = 'crystal';

/** Deterministik PRNG — yeniden çizimde titreşimsiz doku üretimi için */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function parseHex(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

export function blendHex(hexA: string, hexB: string, t: number): string {
  const [r1, g1, b1] = parseHex(hexA);
  const [r2, g2, b2] = parseHex(hexB);
  return toHex(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t);
}

function luminance(hex: string): number {
  const [r, g, b] = parseHex(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(a: string, b: string): number {
  const l1 = luminance(a);
  const l2 = luminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

/** True when the given hex surface is dark enough to need light ink/highlights. */
export function isDarkColor(hex: string): boolean {
  return luminance(hex) < 0.34;
}

export function derivePieceTone(fill: string, tierIndex: number, name: string): DerivedPieceTone {
  const darkInk = '#221A12';
  const lightInk = '#FFF9F0';
  const inkOnPiece = contrastRatio(fill, darkInk) >= contrastRatio(fill, lightInk) ? darkInk : lightInk;
  const weight: MaterialWeight = tierIndex < 2 ? 'light' : tierIndex < 4 ? 'medium' : 'dark';
  return {
    name,
    weight,
    fill,
    fillMid: blendHex(fill, '#140E08', 0.16),
    highlight: blendHex(fill, '#FFFDF5', 0.36),
    edge: blendHex(fill, '#140E08', 0.38),
    stroke: blendHex(fill, '#0D0906', 0.58),
    inkOnPiece,
  };
}

/**
 * 10 gerçek masif ağaç türü — doğal sıcak/soğuk dengeli, asla neon olmayan marquetry paleti.
 * İlk 6 sıra (0..5) 4, 5 ve 6 parçalı harflerde koyu ceviz yuva üstünde maksimum ton/değer ayrışması verir.
 */
export const NATURAL_WOOD_PIECES: readonly DerivedPieceTone[] = [
  { name: 'Akçaağaç', weight: 'light', fill: '#F5EDE0', fillMid: '#E3D5BE', highlight: '#FFFBF3', edge: '#CBB89A', stroke: '#947F60', inkOnPiece: '#2C2218' },
  { name: 'Akdeniz Zeytini', weight: 'medium', fill: '#8E994C', fillMid: '#717B38', highlight: '#B4BF6E', edge: '#4F5720', stroke: '#323810', inkOnPiece: '#FBFDF4' },
  { name: 'Kiraz', weight: 'medium', fill: '#C55D3D', fillMid: '#A1462B', highlight: '#E07F60', edge: '#7A2D17', stroke: '#511A0B', inkOnPiece: '#FFF7F4' },
  { name: 'Bal Çam', weight: 'light', fill: '#DFA14B', fillMid: '#BE8130', highlight: '#F2BE72', edge: '#965E18', stroke: '#663D0B', inkOnPiece: '#2B1A06' },
  { name: 'Maun', weight: 'dark', fill: '#923026', fillMid: '#6E2019', highlight: '#CA6A5F', edge: '#4D120D', stroke: '#2E0905', inkOnPiece: '#FFF4F2' },
  { name: 'Doğal Meşe', weight: 'medium', fill: '#CFA86E', fillMid: '#B1884E', highlight: '#E8CA98', edge: '#8C6732', stroke: '#5E431B', inkOnPiece: '#261A0A' },
  { name: 'Amerikan Cevizi', weight: 'dark', fill: '#6B432D', fillMid: '#50301E', highlight: '#A67A60', edge: '#361E11', stroke: '#1F1008', inkOnPiece: '#FAF3EC' },
  { name: 'Baltık Huş', weight: 'light', fill: '#EBD6A8', fillMid: '#D4BA82', highlight: '#F8E9C8', edge: '#B4955C', stroke: '#7D6333', inkOnPiece: '#2C2111' },
  { name: 'Tik (Teak)', weight: 'medium', fill: '#BF7736', fillMid: '#9B5B22', highlight: '#DB9758', edge: '#753E12', stroke: '#4D2608', inkOnPiece: '#FFF7EF' },
  { name: 'Kestane', weight: 'dark', fill: '#A86A3E', fillMid: '#864F29', highlight: '#C78A5F', edge: '#633718', stroke: '#40220D', inkOnPiece: '#FFF6EF' },
];

export const STUDIO_THEMES: readonly StudioTheme[] = [
  {
    id: 'birch',
    name: 'İskandinav Huş',
    region: 'Kuzey Avrupa',
    motif: 'Selburose',
    isDark: false,
    studioBg: '#F7F2E8',
    glowWarm: 'rgba(229, 200, 148, 0.14)',
    glowFill: 'rgba(255, 250, 238, 0.72)',
    textPrimary: '#1E1912',
    textMuted: '#6A5B47',
    panelBg: '#FFFDF9',
    panelSurface: '#FFFFFF',
    panelWell: '#EFE5D2',
    panelBorder: 'rgba(66,48,22,0.14)',
    chassisFrom: '#DFC08F',
    chassisVia: '#C69F69',
    chassisTo: '#A47E4A',
    chassisBorder: '#F0D9B5',
    cavityBg: '#463322',
    cavityBorder: '#2A1D12',
    socketBg: '#EFE5D2',
    socketHoverBg: '#E4D4B6',
    silhouetteFill: '#24180F',
    silhouetteStroke: '#D5AE60',
    sliderFrom: '#ECCB82',
    sliderVia: '#BA8736',
    sliderTo: '#80571C',
    grainStroke: 'rgba(84,52,18,0.14)',
    swatchPrimary: '#DFC08F',
    swatchAccent: '#C28A42',
    accentColor: '#C28A42',
    acoustic: { pitch: 1.13, decay: 0.94, knock: 1.1 },
  },
  {
    id: 'walnut',
    name: 'Ceviz',
    region: 'Atölye',
    motif: 'Pentamus Kafes',
    isDark: false,
    studioBg: '#F4EFE6',
    glowWarm: 'rgba(176, 134, 88, 0.14)',
    glowFill: 'rgba(255, 252, 245, 0.85)',
    textPrimary: '#1C1917',
    textMuted: '#685D53',
    panelBg: '#FAF8F4',
    panelSurface: '#FFFFFF',
    panelWell: '#EDE6DA',
    panelBorder: 'rgba(28,25,23,0.11)',
    chassisFrom: '#4A372B',
    chassisVia: '#33241B',
    chassisTo: '#211711',
    chassisBorder: '#5A4335',
    cavityBg: '#221812',
    cavityBorder: '#140D09',
    socketBg: '#ECE4D8',
    socketHoverBg: '#E1D5C3',
    silhouetteFill: '#120B07',
    silhouetteStroke: 'rgba(255, 232, 196, 0.28)',
    sliderFrom: '#EBD18A',
    sliderVia: '#C8A252',
    sliderTo: '#8F6A23',
    grainStroke: 'rgba(255, 232, 198, 0.08)',
    swatchPrimary: '#4A372B',
    swatchAccent: '#C8A252',
    accentColor: '#D94E28',
    acoustic: { pitch: 0.94, decay: 1.1, knock: 0.92 },
  },
  {
    id: 'olive',
    name: 'Zeytin & Adaçayı',
    region: 'Peru',
    motif: 'İnka Chakana',
    isDark: false,
    studioBg: '#EBF0E6',
    glowWarm: 'rgba(134, 166, 114, 0.16)',
    glowFill: 'rgba(248, 252, 244, 0.75)',
    textPrimary: '#162118',
    textMuted: '#4B5E4E',
    panelBg: '#F6F9F3',
    panelSurface: '#FFFFFF',
    panelWell: '#E4EBE0',
    panelBorder: 'rgba(34,62,40,0.13)',
    chassisFrom: '#8DA07B',
    chassisVia: '#6D825D',
    chassisTo: '#506243',
    chassisBorder: '#AEC09C',
    cavityBg: '#D4DFCD',
    cavityBorder: '#A0B396',
    socketBg: '#E9F0E3',
    socketHoverBg: '#D9E6CF',
    silhouetteFill: '#263628',
    silhouetteStroke: '#182419',
    sliderFrom: '#EBD18A',
    sliderVia: '#B38B3C',
    sliderTo: '#7D5E22',
    grainStroke: 'rgba(32,52,24,0.08)',
    swatchPrimary: '#6E835E',
    swatchAccent: '#76A85E',
    accentColor: '#6D825D',
    acoustic: { pitch: 1.07, decay: 0.96, knock: 1.08 },
  },
  {
    id: 'pomegranate',
    name: 'Nar & Terracotta',
    region: 'İspanya',
    motif: 'Alhambra Kemeri',
    isDark: false,
    studioBg: '#FBECE9',
    glowWarm: 'rgba(220, 134, 126, 0.16)',
    glowFill: 'rgba(255, 246, 242, 0.76)',
    textPrimary: '#291216',
    textMuted: '#784D56',
    panelBg: '#FFF7F6',
    panelSurface: '#FFFFFF',
    panelWell: '#F7E1E0',
    panelBorder: 'rgba(110,28,44,0.13)',
    chassisFrom: '#CC6E74',
    chassisVia: '#AD4F58',
    chassisTo: '#883640',
    chassisBorder: '#E5969B',
    cavityBg: '#EED4D1',
    cavityBorder: '#CA9B9B',
    socketBg: '#F7E7E5',
    socketHoverBg: '#EED2CF',
    silhouetteFill: '#3D1D22',
    silhouetteStroke: '#281115',
    sliderFrom: '#F0D796',
    sliderVia: '#C6A04C',
    sliderTo: '#8F6F27',
    grainStroke: 'rgba(84,18,30,0.08)',
    swatchPrimary: '#AD4F58',
    swatchAccent: '#E05D72',
    accentColor: '#AD4F58',
    acoustic: { pitch: 1.0, decay: 1.16, knock: 1.0 },
  },
  {
    id: 'carrara',
    name: 'Carrara & Buz',
    region: 'İtalya',
    motif: 'Pietra Dura',
    isDark: false,
    studioBg: '#EEF3F7',
    glowWarm: 'rgba(130, 174, 214, 0.15)',
    glowFill: 'rgba(250, 253, 255, 0.85)',
    textPrimary: '#131C26',
    textMuted: '#4F6075',
    panelBg: '#F8FBFE',
    panelSurface: '#FFFFFF',
    panelWell: '#E4ECF3',
    panelBorder: 'rgba(24,52,82,0.12)',
    chassisFrom: '#CBD6E2',
    chassisVia: '#AEBCCB',
    chassisTo: '#8C9CAE',
    chassisBorder: '#E3ECF5',
    cavityBg: '#D6E0EA',
    cavityBorder: '#A8B8C9',
    socketBg: '#E8EFF6',
    socketHoverBg: '#D6E3EF',
    silhouetteFill: '#1E2D3D',
    silhouetteStroke: '#111B26',
    sliderFrom: '#EBD18A',
    sliderVia: '#BA913E',
    sliderTo: '#87651F',
    grainStroke: 'rgba(32,54,78,0.06)',
    swatchPrimary: '#BCCBD9',
    swatchAccent: '#3874AE',
    accentColor: '#3874AE',
    acoustic: { pitch: 1.11, decay: 1.04, knock: 1.05 },
  },
  {
    id: 'cedar',
    name: 'Amber Sedir',
    region: 'Batı Afrika',
    motif: 'Kente',
    isDark: false,
    studioBg: '#FAF1E7',
    glowWarm: 'rgba(224, 152, 92, 0.17)',
    glowFill: 'rgba(255, 248, 238, 0.78)',
    textPrimary: '#241812',
    textMuted: '#7B5A49',
    panelBg: '#FEF9F4',
    panelSurface: '#FFFFFF',
    panelWell: '#F4E8DD',
    panelBorder: 'rgba(104,50,23,0.12)',
    chassisFrom: '#D69464',
    chassisVia: '#B87648',
    chassisTo: '#94582F',
    chassisBorder: '#E7AF84',
    cavityBg: '#EBD7C3',
    cavityBorder: '#C8A689',
    socketBg: '#F4E5D5',
    socketHoverBg: '#EAD2BA',
    silhouetteFill: '#3B2113',
    silhouetteStroke: '#24130A',
    sliderFrom: '#F7CC8B',
    sliderVia: '#CE8945',
    sliderTo: '#945821',
    grainStroke: 'rgba(92,42,14,0.08)',
    swatchPrimary: '#CC8654',
    swatchAccent: '#F3B469',
    accentColor: '#CE8945',
    acoustic: { pitch: 1.09, decay: 1.02, knock: 1.05 },
  },
  {
    id: 'night',
    name: 'Gece',
    region: 'Fas',
    motif: 'Zellige',
    isDark: true,
    studioBg: '#27201B',
    glowWarm: 'rgba(240, 198, 108, 0.13)',
    glowFill: 'rgba(255, 238, 206, 0.08)',
    textPrimary: '#FAF5ED',
    textMuted: '#C9BEB0',
    panelBg: '#332A23',
    panelSurface: '#3E332B',
    panelWell: '#231C17',
    panelBorder: 'rgba(250,242,228,0.18)',
    chassisFrom: '#4D3E32',
    chassisVia: '#3B2F25',
    chassisTo: '#2B221A',
    chassisBorder: '#6B5747',
    cavityBg: '#251C16',
    cavityBorder: '#17110D',
    socketBg: '#332820',
    socketHoverBg: '#423429',
    silhouetteFill: '#120D0A',
    silhouetteStroke: '#6B5747',
    sliderFrom: '#F4DC94',
    sliderVia: '#CAA045',
    sliderTo: '#946E24',
    grainStroke: 'rgba(245,214,168,0.085)',
    swatchPrimary: '#3A3027',
    swatchAccent: '#F0CA6C',
    accentColor: '#CAA045',
    acoustic: { pitch: 0.9, decay: 1.18, knock: 0.96 },
  },
  {
    id: 'velvet',
    name: 'Kadife',
    region: 'Rusya',
    motif: 'Fabergé',
    isDark: true,
    studioBg: '#18362C',
    glowWarm: 'rgba(240, 204, 114, 0.13)',
    glowFill: 'rgba(182, 234, 210, 0.08)',
    textPrimary: '#F7F3E8',
    textMuted: '#BDDBD0',
    panelBg: '#204538',
    panelSurface: '#285646',
    panelWell: '#152F26',
    panelBorder: 'rgba(240,206,118,0.24)',
    chassisFrom: '#316350',
    chassisVia: '#244C3D',
    chassisTo: '#1A382D',
    chassisBorder: '#4D8B74',
    cavityBg: '#122920',
    cavityBorder: '#0A1A14',
    socketBg: '#1B3B2F',
    socketHoverBg: '#244F3F',
    silhouetteFill: '#081510',
    silhouetteStroke: '#4D8B74',
    sliderFrom: '#F7DF96',
    sliderVia: '#CFA448',
    sliderTo: '#997324',
    grainStroke: 'rgba(220,248,232,0.08)',
    swatchPrimary: '#224F40',
    swatchAccent: '#F0CC72',
    accentColor: '#CFA448',
    acoustic: { pitch: 0.96, decay: 1.2, knock: 0.92 },
  },
  {
    id: 'slate',
    name: 'Arduvaz',
    region: 'Japonya',
    motif: 'Seigaiha',
    isDark: true,
    studioBg: '#242D36',
    glowWarm: 'rgba(234, 180, 128, 0.12)',
    glowFill: 'rgba(210, 228, 245, 0.09)',
    textPrimary: '#F4F6F9',
    textMuted: '#B7C2CE',
    panelBg: '#2E3944',
    panelSurface: '#384553',
    panelWell: '#202830',
    panelBorder: 'rgba(244,246,249,0.18)',
    chassisFrom: '#495869',
    chassisVia: '#384452',
    chassisTo: '#29323D',
    chassisBorder: '#677A8F',
    cavityBg: '#1B232B',
    cavityBorder: '#10151A',
    socketBg: '#26313C',
    socketHoverBg: '#32404E',
    silhouetteFill: '#0E141A',
    silhouetteStroke: '#677A8F',
    sliderFrom: '#F5C99A',
    sliderVia: '#C98A52',
    sliderTo: '#945D2E',
    grainStroke: 'rgba(210,226,242,0.08)',
    swatchPrimary: '#3B4754',
    swatchAccent: '#E6AA70',
    accentColor: '#C98A52',
    acoustic: { pitch: 0.88, decay: 1.14, knock: 1.02 },
  },
  {
    id: 'obsidian',
    name: 'Obsidyen & Kor',
    region: 'Çin',
    motif: 'Huiwen',
    isDark: true,
    studioBg: '#241A1E',
    glowWarm: 'rgba(255, 117, 59, 0.16)',
    glowFill: 'rgba(255, 192, 152, 0.07)',
    textPrimary: '#FAF5F2',
    textMuted: '#D1C4BF',
    panelBg: '#32252A',
    panelSurface: '#3E2E34',
    panelWell: '#21181B',
    panelBorder: 'rgba(255,144,92,0.28)',
    chassisFrom: '#5E2E2B',
    chassisVia: '#472120',
    chassisTo: '#311617',
    chassisBorder: '#944435',
    cavityBg: '#241315',
    cavityBorder: '#14090B',
    socketBg: '#331B1E',
    socketHoverBg: '#442428',
    silhouetteFill: '#0D0607',
    silhouetteStroke: '#944435',
    sliderFrom: '#FFB27A',
    sliderVia: '#F0642E',
    sliderTo: '#AD3410',
    grainStroke: 'rgba(255,134,82,0.10)',
    swatchPrimary: '#3B1E1F',
    swatchAccent: '#FF753B',
    accentColor: '#F0642E',
    acoustic: { pitch: 0.85, decay: 1.22, knock: 1.04 },
  },
  {
    id: 'sapphire',
    name: 'Gece Safiri & Pirinç',
    region: 'İznik',
    motif: 'İznik Çini',
    isDark: true,
    studioBg: '#16233E',
    glowWarm: 'rgba(143, 194, 250, 0.14)',
    glowFill: 'rgba(250, 231, 172, 0.07)',
    textPrimary: '#F4F7FC',
    textMuted: '#BACAE3',
    panelBg: '#1F3054',
    panelSurface: '#273C68',
    panelWell: '#142038',
    panelBorder: 'rgba(156,196,255,0.24)',
    chassisFrom: '#33528F',
    chassisVia: '#263F72',
    chassisTo: '#1A2D54',
    chassisBorder: '#6084C9',
    cavityBg: '#0E192E',
    cavityBorder: '#08101E',
    socketBg: '#1A2D52',
    socketHoverBg: '#243C6C',
    silhouetteFill: '#070E1E',
    silhouetteStroke: '#4265A3',
    sliderFrom: '#F7E19C',
    sliderVia: '#E0BA62',
    sliderTo: '#A5802E',
    grainStroke: 'rgba(190,218,255,0.095)',
    swatchPrimary: '#284178',
    swatchAccent: '#E0BA62',
    accentColor: '#E0BA62',
    acoustic: { pitch: 1.04, decay: 1.15, knock: 0.98 },
  },
];

export const MATERIAL_COLLECTIONS: readonly MaterialCollection[] = [
  {
    id: 'natural',
    name: 'Masif Ahşap',
    patternMode: 'natural',
    swatchA: '#DFA14B',
    swatchB: '#6B432D',
    recommendedTheme: 'walnut',
    recommendedSound: 'wood',
    altTheme: 'walnut',
    altSound: 'wood',
    tiers: ['#ECCB56', '#3F9CB3', '#CF5834', '#4F9452', '#C44A7E', '#3D488C'],
  },
  {
    id: 'classic',
    name: 'Klasik Renkli',
    patternMode: 'classic',
    swatchA: '#2D7FA3',
    swatchB: '#CA3D34',
    recommendedTheme: 'night',
    recommendedSound: 'brass',
    altTheme: 'night',
    altSound: 'brass',
    tiers: ['#ECC038', '#2CAED1', '#D9433B', '#48A64E', '#CC4590', '#4A48A6'],
  },
  {
    id: 'marble',
    name: 'Doğal Mermer',
    patternMode: 'marble',
    swatchA: '#EFECE6',
    swatchB: '#1E5C54',
    recommendedTheme: 'carrara',
    recommendedSound: 'marble',
    altTheme: 'carrara',
    altSound: 'marble',
    tiers: ['#E6CC7A', '#48A3BA', '#C95A42', '#52945B', '#BF4E82', '#3F4E94'],
  },
  {
    id: 'iznik',
    name: 'İznik Çini',
    patternMode: 'iznik',
    swatchA: '#1D5AA8',
    swatchB: '#B84A5E',
    recommendedTheme: 'sapphire',
    recommendedSound: 'crystal',
    altTheme: 'sapphire',
    altSound: 'crystal',
    tiers: ['#EFE8D6', '#1D704D', '#B64C62', '#1F5BA8', '#223A69', '#C89B3C'],
  },
  {
    id: 'sunset',
    name: 'Gün Batımı',
    patternMode: 'sunset',
    swatchA: '#F76E2A',
    swatchB: '#A854C9',
    recommendedTheme: 'cedar',
    recommendedSound: 'wind',
    altTheme: 'cedar',
    altSound: 'bamboo',
    tiers: ['#F2C254', '#42A8BD', '#E04D38', '#589659', '#D64588', '#534099'],
  },
  {
    id: 'magma',
    name: 'Magma Taşı',
    patternMode: 'magma',
    swatchA: '#343138',
    swatchB: '#FF6B1A',
    recommendedTheme: 'obsidian',
    recommendedSound: 'brass',
    altTheme: 'obsidian',
    altSound: 'brass',
    tiers: ['#EBB452', '#38A2B8', '#DB442E', '#539458', '#D13B78', '#524494'],
  },
  {
    id: 'stained',
    name: 'Vitray Cam',
    patternMode: 'stained',
    swatchA: '#1E6AD4',
    swatchB: '#E89D1E',
    recommendedTheme: 'velvet',
    recommendedSound: 'crystal',
    altTheme: 'sapphire',
    altSound: 'crystal',
    tiers: ['#EECA36', '#29B8D6', '#DE443E', '#46A854', '#D6459D', '#4F42AD'],
  },
  {
    id: 'metallic',
    name: 'Metalik & Sedef',
    patternMode: 'metallic',
    swatchA: '#E6B84C',
    swatchB: '#3F8C7E',
    recommendedTheme: 'slate',
    recommendedSound: 'brass',
    altTheme: 'velvet',
    altSound: 'brass',
    tiers: ['#9FAAB8', '#35A18D', '#CF5D3A', '#4482CC', '#E0AB36', '#6D3E69'],
  },
  {
    id: 'pastel',
    name: 'Botanik Pastel',
    patternMode: 'pastel',
    swatchA: '#DF8696',
    swatchB: '#7FB392',
    recommendedTheme: 'olive',
    recommendedSound: 'bamboo',
    altTheme: 'birch',
    altSound: 'bamboo',
    tiers: ['#E6CD73', '#4EA6BA', '#CF644C', '#5C9C5E', '#C75884', '#475296'],
  },
  {
    id: 'marshmallow',
    name: 'Şeker & Pop',
    patternMode: 'marshmallow',
    swatchA: '#FF9CC2',
    swatchB: '#90E6D4',
    recommendedTheme: 'pomegranate',
    recommendedSound: 'wind',
    altTheme: 'birch',
    altSound: 'bamboo',
    tiers: ['#F2CA3A', '#2EC4D6', '#EB524B', '#4AB35E', '#E34298', '#5446B8'],
  },
];

export const SOUND_PROFILE_LABELS: Record<SoundProfileId, string> = {
  wood: 'Ahşap',
  marble: 'Mermer',
  wind: 'Rüzgar',
  crystal: 'Kristal',
  bamboo: 'Bambu',
  brass: 'Pirinç',
};

export const STUDIO_HARMONY_COMBOS: readonly {
  theme: WoodThemeId;
  material: MaterialPaletteId;
  sound: SoundProfileId;
}[] = [
  { theme: 'walnut', material: 'natural', sound: 'wood' },
  { theme: 'carrara', material: 'marble', sound: 'marble' },
  { theme: 'sapphire', material: 'iznik', sound: 'crystal' },
  { theme: 'night', material: 'classic', sound: 'brass' },
  { theme: 'olive', material: 'pastel', sound: 'bamboo' },
  { theme: 'cedar', material: 'sunset', sound: 'wind' },
  { theme: 'obsidian', material: 'magma', sound: 'brass' },
  { theme: 'velvet', material: 'stained', sound: 'crystal' },
  { theme: 'slate', material: 'metallic', sound: 'brass' },
  { theme: 'pomegranate', material: 'marshmallow', sound: 'wind' },
  { theme: 'birch', material: 'pastel', sound: 'bamboo' },
];

export function getStudioTheme(id: WoodThemeId | string | undefined): StudioTheme {
  return STUDIO_THEMES.find((t) => t.id === id) ?? STUDIO_THEMES.find((t) => t.id === DEFAULT_WOOD_THEME) ?? STUDIO_THEMES[0];
}

export function getMaterialCollection(
  id: MaterialPaletteId | string | undefined
): MaterialCollection {
  return MATERIAL_COLLECTIONS.find((m) => m.id === id) ?? MATERIAL_COLLECTIONS.find((m) => m.id === DEFAULT_MATERIAL_PALETTE) ?? MATERIAL_COLLECTIONS[0];
}

export function getPieceTonesForMaterial(id: MaterialPaletteId): readonly DerivedPieceTone[] {
  if (id === 'natural') return NATURAL_WOOD_PIECES;
  const mat = getMaterialCollection(id);
  return mat.tiers.map((hex, i) => derivePieceTone(hex, i, `${mat.name} ${i + 1}`));
}

/** Tahtadan kusursuz ayrışma kuralı */
export function getPieceOutlineColor(tone: DerivedPieceTone, isDarkBoard: boolean): string {
  return isDarkBoard
    ? blendHex(tone.highlight, tone.fill, 0.42)
    : blendHex(tone.stroke, '#120C07', 0.26);
}

/** Ahenk butonu: uyumsuzsa malzemenin önerilen eşleşmesine getir, uyumluysa sonraki üçlüye geç */
export function getNextHarmonyCombo(
  currentTheme: WoodThemeId,
  currentMaterial: MaterialPaletteId,
  currentSound: SoundProfileId
): { theme: WoodThemeId; material: MaterialPaletteId; sound: SoundProfileId } {
  const idx = STUDIO_HARMONY_COMBOS.findIndex(
    (c) => c.theme === currentTheme && c.material === currentMaterial && c.sound === currentSound
  );
  if (idx === -1) {
    const mat = getMaterialCollection(currentMaterial);
    return {
      theme: mat.recommendedTheme,
      material: mat.id,
      sound: mat.recommendedSound,
    };
  }
  return STUDIO_HARMONY_COMBOS[(idx + 1) % STUDIO_HARMONY_COMBOS.length];
}

export function applyThemeToDocument(themeId: WoodThemeId): void {
  if (typeof document === 'undefined') return;
  const theme = getStudioTheme(themeId);
  const root = document.documentElement;
  root.setAttribute('data-wood-theme', theme.id);
  if (theme.isDark) {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  root.style.backgroundColor = theme.studioBg;
  let meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.setAttribute('name', 'theme-color');
    document.head.appendChild(meta);
  }
  meta.setAttribute('content', theme.studioBg);
}
