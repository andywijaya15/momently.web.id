export type UserRole = "user" | "admin";

export interface User {
  id: string;
  name: string;
  email: string;
  password_hash: string | null;
  google_id: string | null;
  email_verified_at: string | null;
  role: UserRole;
  created_at: string;
}

export interface Session {
  id: string;
  user_id: string;
  expires_at: string;
  created_at: string;
}

export type EventType = "nikah" | "ultah" | "khitanan" | "lainnya";

export interface Template {
  id: string;
  name: string;
  description: string | null;
  event_type: EventType;
  base_layout: string;
  config_json: string;
  thumbnail_url: string | null;
  version: number;
  is_premium: number;
  is_active: number;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface SettingRow {
  key: string;
  value_json: string;
  updated_at: string;
}

export type InvitationPlan = "free" | "paid";
export type InvitationStatus = "draft" | "active" | "expired" | "suspended";

export interface Invitation {
  id: string;
  user_id: string;
  template_id: string;
  slug: string;
  slug_changed_count: number;
  event_type: EventType;
  title: string;
  event_date: string | null;
  event_time: string | null;
  location_name: string | null;
  location_map_url: string | null;
  love_story: string | null;
  music_url: string | null;
  settings_json: string;
  plan: InvitationPlan;
  status: InvitationStatus;
  view_count: number;
  published_at: string | null;
  expires_at: string | null;
  deleted_at: string | null;
  created_at: string;
}

export interface Guest {
  id: string;
  invitation_id: string;
  guest_name: string;
  created_at: string;
}

export type AttendanceStatus = "hadir" | "tidak_hadir" | "ragu";

export interface RSVP {
  id: string;
  invitation_id: string;
  guest_id: string | null;
  guest_name: string;
  attendance: AttendanceStatus;
  total_people: number;
  message: string | null;
  is_hidden: number;
  created_at: string;
}

export interface GalleryPhoto {
  id: string;
  invitation_id: string;
  photo_url: string;
  sort_order: number;
}

export interface GiftAccount {
  id: string;
  invitation_id: string;
  bank_name: string | null;
  account_number: string | null;
  account_holder: string | null;
  qris_url: string | null;
}

export type TransactionType = "upgrade" | "perpanjang";
export type TransactionStatus = "pending" | "success" | "failed" | "expired";

export interface Transaction {
  id: string;
  user_id: string;
  invitation_id: string;
  type: TransactionType;
  amount: number;
  provider: string;
  provider_ref: string | null;
  status: TransactionStatus;
  paid_at: string | null;
  created_at: string;
}

export interface InvitationView {
  invitation_id: string;
  view_date: string;
  count: number;
}

export interface PricingSetting {
  upgrade_price: number;
  currency: string;
}

export interface LimitsSetting {
  max_draft_per_account: number;
  free: {
    active_days: number;
    max_active_invitations: number;
    watermark: boolean;
    max_rsvps: number;
    max_photos: number;
    allow_music: boolean;
    allow_gift: boolean;
    allow_export_csv: boolean;
  };
  paid: {
    active_days: number;
    watermark: boolean;
    max_rsvps: number | null;
    max_photos: number;
    allow_music: boolean;
    allow_gift: boolean;
    allow_export_csv: boolean;
  };
}

export interface WebhookLog {
  id: string;
  provider: string;
  event_type: string | null;
  payload_json: string;
  status: string;
  error_message: string | null;
  created_at: string;
}
