-- 0002_seed_data.sql
-- Momently Initial Seed Data (Settings & Templates)

-- 1. Settings Seed
INSERT OR REPLACE INTO settings (key, value_json, updated_at) VALUES
(
  'pricing',
  '{"upgrade_price":99000,"currency":"IDR"}',
  '2026-09-30T00:00:00.000Z'
),
(
  'limits',
  '{"max_draft_per_account":5,"free":{"active_days":14,"max_active_invitations":1,"watermark":true,"max_rsvps":20,"max_photos":3,"allow_music":false,"allow_gift":false,"allow_export_csv":false},"paid":{"active_days":365,"watermark":false,"max_rsvps":null,"max_photos":20,"allow_music":true,"allow_gift":true,"allow_export_csv":true}}',
  '2026-09-30T00:00:00.000Z'
),
(
  'reserved_slugs',
  '["www","app","api","admin","mail","static","cdn","assets","docs","help","support","blog","dev","staging","test","dashboard","billing","webhook","login","register","status","health"]',
  '2026-09-30T00:00:00.000Z'
),
(
  'banned_words',
  '["judi","slot","porn","bokep","penipuan","scam","narkoba","sara","kasino","togel"]',
  '2026-09-30T00:00:00.000Z'
);

-- 2. Templates Seed (1 base layout 'single_page_scroll', 3 themes: elegan, rustic, minimalis)
INSERT OR REPLACE INTO templates (
  id, name, description, event_type, base_layout, config_json, thumbnail_url, version, is_premium, is_active, sort_order, created_at, updated_at
) VALUES
(
  'tpl_elegan_01',
  'Elegan Royal',
  'Tema mewah dengan nuansa emas klasik dan tipografi elegan.',
  'nikah',
  'single_page_scroll',
  '{"theme":"elegan","palette":{"primary":"#b8860b","secondary":"#2c2a29","background":"#faf8f5","surface":"#ffffff","text":"#1a1a1a","muted":"#737373","accent":"#d4af37"},"fonts":{"heading":"Playfair Display, serif","body":"Plus Jakarta Sans, sans-serif"},"sections":[{"id":"cover","enabled":true,"title":"Buka Undangan"},{"id":"couple","enabled":true,"title":"Mempelai"},{"id":"event","enabled":true,"title":"Waktu & Tempat"},{"id":"countdown","enabled":true,"title":"Hitung Mundur"},{"id":"love_story","enabled":true,"title":"Kisah Cinta"},{"id":"gallery","enabled":true,"title":"Galeri Foto"},{"id":"rsvp","enabled":true,"title":"Konfirmasi Kehadiran"},{"id":"gift","enabled":true,"title":"Amplop Digital"}],"animation":"fade-up"}',
  'https://cdn.momently.web.id/templates/elegan-thumb.webp',
  1,
  0,
  1,
  1,
  '2026-09-30T00:00:00.000Z',
  '2026-09-30T00:00:00.000Z'
),
(
  'tpl_rustic_01',
  'Warm Rustic',
  'Tema hangat bernuansa kayu alami, earth tone, dan kehangatan dedaunan.',
  'nikah',
  'single_page_scroll',
  '{"theme":"rustic","palette":{"primary":"#8b5e34","secondary":"#4a5320","background":"#f7f4ee","surface":"#ffffff","text":"#292524","muted":"#78716c","accent":"#c28d58"},"fonts":{"heading":"Cinzel, serif","body":"Inter, sans-serif"},"sections":[{"id":"cover","enabled":true,"title":"Buka Undangan"},{"id":"couple","enabled":true,"title":"Mempelai"},{"id":"event","enabled":true,"title":"Waktu & Tempat"},{"id":"countdown","enabled":true,"title":"Hitung Mundur"},{"id":"love_story","enabled":true,"title":"Kisah Kami"},{"id":"gallery","enabled":true,"title":"Momen Bahagia"},{"id":"rsvp","enabled":true,"title":"Ucapan & Doa"},{"id":"gift","enabled":true,"title":"Kado Pernikahan"}],"animation":"fade-in"}',
  'https://cdn.momently.web.id/templates/rustic-thumb.webp',
  1,
  0,
  1,
  2,
  '2026-09-30T00:00:00.000Z',
  '2026-09-30T00:00:00.000Z'
),
(
  'tpl_minimalis_01',
  'Modern Minimalis',
  'Tampilan bersih editorial, modern, dan bernuansa galeri Renaissance putty.',
  'nikah',
  'single_page_scroll',
  '{"theme":"minimalis","palette":{"primary":"#000000","secondary":"#595855","background":"#c4c3b6","surface":"#e7e5e4","text":"#000000","muted":"#595855","accent":"#000000"},"fonts":{"heading":"Davinci, Playfair Display, serif","body":"Helvetica Now, Inter, sans-serif"},"sections":[{"id":"cover","enabled":true,"title":"Undangan"},{"id":"couple","enabled":true,"title":"Mempelai"},{"id":"event","enabled":true,"title":"Rangkaian Acara"},{"id":"countdown","enabled":true,"title":"Menuju Hari H"},{"id":"love_story","enabled":true,"title":"Cerita Kami"},{"id":"gallery","enabled":true,"title":"Galeri"},{"id":"rsvp","enabled":true,"title":"RSVP & Ucapan"},{"id":"gift","enabled":true,"title":"Tanda Kasih"}],"animation":"none"}',
  'https://cdn.momently.web.id/templates/minimalis-thumb.webp',
  1,
  0,
  1,
  3,
  '2026-09-30T00:00:00.000Z',
  '2026-09-30T00:00:00.000Z'
);
