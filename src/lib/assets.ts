import catalogData from "../../assets/catalog.json";
import type {
  AttireStyle,
  CompanionPetKey,
  GuestAvatarKey,
  VenueBgKey,
} from "../types";

export interface AssetCatalogEntry {
  category: string;
  name: string;
  width: number;
  height: number;
  frames: number;
  png: string;
  sheet: string;
  aseprite: string;
  desc: string;
  scale: number;
}

const CATALOG_MAP = new Map<string, AssetCatalogEntry>();
for (const item of catalogData as AssetCatalogEntry[]) {
  CATALOG_MAP.set(item.name, item);
}

export const VENUE_OPTIONS: ReadonlyArray<{
  key: VenueBgKey;
  label: string;
  desc: string;
}> = [
  {
    key: "venue_pendopo_courtyard",
    label: "Pendopo Agung Jawa",
    desc: "Pelataran pendopo klasik dengan ukiran kayu & taman keraton",
  },
  {
    key: "venue_beach_ceremony",
    label: "Tepi Pantai Tropis",
    desc: "Altar kayu di atas pasir putih dengan debur ombak biru",
  },
  {
    key: "venue_tea_garden",
    label: "Perkebunan Teh Pagi",
    desc: "Bukit kebun teh hijau berkabus dengan udara sejuk",
  },
  {
    key: "venue_moonlit_lake_dock",
    label: "Dermaga Danau Malam",
    desc: "Dermaga kayu di bawah sinar purnama & lentera air",
  },
  {
    key: "venue_orchid_glasshouse",
    label: "Rumah Kaca Anggrek",
    desc: "Konservatori kaca klasik penuh anggrek putih & ungu",
  },
  {
    key: "venue_lantern_courtyard",
    label: "Pelataran Lampion Kota Tua",
    desc: "Halaman berbatu hangat dengan ratusan lampion merah-emas",
  },
  {
    key: "venue_waterfall_garden",
    label: "Taman Air Terjun",
    desc: "Taman tebing hijau dengan gemericik air terjun alami",
  },
  {
    key: "venue_art_deco_ballroom",
    label: "Grand Art Deco Ballroom",
    desc: "Aula marmer mewah dengan lampu kristal & pilar emas",
  },
];

export const ATTIRE_OPTIONS: ReadonlyArray<{
  key: AttireStyle;
  label: string;
}> = [
  { key: "adat", label: "Adat Jawa (Beskap & Kebaya Siger)" },
  { key: "modern", label: "Modern (Royal Tuxedo & White Ballgown)" },
];

export const PET_OPTIONS: ReadonlyArray<{
  key: CompanionPetKey;
  label: string;
}> = [
  { key: "pet_bunny_ringbearer", label: "Kelinci Pembawa Cincin" },
  { key: "pet_cat_flowercrown", label: "Kucing Mahkota Bunga" },
  { key: "pet_bird_loveletter", label: "Burung Pembawa Surat Cinta" },
  { key: "pet_cloud_spirit", label: "Roh Awan Pink" },
];

export const GUEST_AVATAR_OPTIONS: ReadonlyArray<{
  key: GuestAvatarKey;
  label: string;
}> = [
  { key: "guest_man_batik", label: "Pria Batik" },
  { key: "guest_woman_dress", label: "Wanita Gaun Pastel" },
  { key: "guest_bridesmaid", label: "Bridesmaid Buket" },
  { key: "guest_best_man", label: "Best Man Jas" },
  { key: "guest_elder_hijab", label: "Ibu Kebaya Hijab" },
  { key: "guest_grandma_kebaya", label: "Nenek Kebaya" },
  { key: "guest_grandpa_peci", label: "Bapak/Kakek Peci" },
  { key: "guest_wheelchair", label: "Tamu Kursi Roda" },
  { key: "guest_flower_girl", label: "Flower Girl" },
  { key: "guest_page_boy", label: "Page Boy" },
];

export function hasAsset(name: string): boolean {
  return CATALOG_MAP.has(name);
}

export function getAssetMeta(name: string): {
  png: string;
  sheet: string;
  width: number;
  height: number;
  frames: number;
  scale: number;
} {
  const entry =
    CATALOG_MAP.get(name) ||
    CATALOG_MAP.get("venue_pendopo_courtyard")!;
  return {
    png: `/assets/${entry.png}`,
    sheet: `/assets/${entry.sheet}`,
    width: entry.width,
    height: entry.height,
    frames: entry.frames,
    scale: entry.scale || 4,
  };
}

export function getAllCatalogEntries(): AssetCatalogEntry[] {
  return catalogData as AssetCatalogEntry[];
}
