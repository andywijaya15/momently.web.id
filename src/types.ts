export type VenueBgKey =
  | "venue_pendopo_courtyard"
  | "venue_beach_ceremony"
  | "venue_tea_garden"
  | "venue_moonlit_lake_dock"
  | "venue_orchid_glasshouse"
  | "venue_lantern_courtyard"
  | "venue_waterfall_garden"
  | "venue_art_deco_ballroom";

export type AttireStyle = "modern" | "adat";

export type CompanionPetKey =
  | "pet_bunny_ringbearer"
  | "pet_cat_flowercrown"
  | "pet_bird_loveletter"
  | "pet_cloud_spirit";

export type MusicTheme = "gamelan" | "romantis" | "custom";

export type GuestAvatarKey =
  | "guest_man_batik"
  | "guest_woman_dress"
  | "guest_grandma_kebaya"
  | "guest_grandpa_peci"
  | "guest_flower_girl"
  | "guest_page_boy"
  | "guest_bridesmaid"
  | "guest_best_man"
  | "guest_wheelchair"
  | "guest_elder_hijab";

export interface UserRecord {
  id: string;
  email: string;
  name: string;
  role: "user" | "admin";
  created_at: string;
}

export interface InvitationRecord {
  id: string;
  user_id: string;
  slug: string;
  status: "draft" | "published";
  venue_bg: VenueBgKey;
  attire_style: AttireStyle;
  companion_pet: CompanionPetKey;
  music_theme: MusicTheme;
  music_url: string | null;
  groom_name: string;
  groom_nickname: string;
  groom_parents: string;
  groom_instagram: string;
  groom_photo_url: string | null;
  bride_name: string;
  bride_nickname: string;
  bride_parents: string;
  bride_instagram: string;
  bride_photo_url: string | null;
  wedding_date: string;
  opening_quote: string;
  dress_code: string;
  livestream_url: string | null;
  shuttle_info: string | null;
  wheelchair_accessible: number;
  views_count: number;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface EventItem {
  id: string;
  invitation_id: string;
  title: string;
  event_date: string;
  start_time: string;
  end_time: string;
  venue_name: string;
  address: string;
  map_url: string;
  sort_order: number;
}

export interface LoveStoryItem {
  id: string;
  invitation_id: string;
  period: string;
  title: string;
  story: string;
  sort_order: number;
}

export interface GalleryPhotoItem {
  id: string;
  invitation_id: string;
  url: string;
  caption: string;
  sort_order: number;
}

export interface GiftAccountItem {
  id: string;
  invitation_id: string;
  bank_name: string;
  account_number: string;
  account_holder: string;
  qris_url: string | null;
  shipping_address: string | null;
  sort_order: number;
}

export interface GuestItem {
  id: string;
  invitation_id: string;
  name: string;
  phone: string;
  group_name: string;
  guest_code: string;
  opened_at: string | null;
  created_at: string;
}

export interface RsvpItem {
  id: string;
  invitation_id: string;
  guest_name: string;
  attendance: "hadir" | "tidak_hadir" | "ragu";
  pax: number;
  message: string;
  avatar_key: GuestAvatarKey;
  is_hidden: number;
  created_at: string;
}

export interface InvitationBundle {
  invitation: InvitationRecord;
  events: EventItem[];
  love_stories: LoveStoryItem[];
  gallery_photos: GalleryPhotoItem[];
  gift_accounts: GiftAccountItem[];
  guests: GuestItem[];
  rsvps: RsvpItem[];
}
