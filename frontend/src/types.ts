export type Role = 'super_admin' | 'org_admin' | 'org_operator' | 'org_viewer';

export interface Organization {
  id: string;
  name: string;
  slug: string;
  created_at: string;
  updated_at: string;
}

export type DeviceProvider = 'vnnox' | 'lan_direct' | 'mock';

export interface Device {
  id: string;
  organization_id: string;
  provider: DeviceProvider;
  name: string;
  model: string | null;
  device_key: string;
  ip_address: string | null;
  port: number;
  location: string | null;
  width_px: number | null;
  height_px: number | null;
  dual_panel: boolean;
  last_seen_at: string | null;
  online: boolean;
  firmware: string | null;
  metadata: Record<string, unknown>;
  // Brightness automation
  auto_brightness_enabled: boolean;
  latitude: string | null;
  longitude: string | null;
  brightness_day: number;
  brightness_night: number;
  brightness_offset_minutes: number;
  last_applied_brightness: number | null;
  last_applied_at: string | null;
  // Off hours (daily screen off window, local time)
  screen_off_enabled: boolean;
  screen_off_start: string | null; // "HH:MM:SS"
  screen_off_end: string | null;
  screen_off_tz: string;
  last_screen_power: 'OPEN' | 'CLOSE' | null;
  last_screen_power_at: string | null;
  // Rentals
  is_rentable: boolean;
  daily_rate: string | null;
  weekly_rate: string | null;
  monthly_rate: string | null;
  rental_currency: string;
  // Marketing (shown on holmgraphics.ca/advertise)
  photos: string[];
  traffic_stat: string | null;
  description: string | null;
  // Ad slot rotation
  max_ads: number;
  ad_slot_seconds: number;
  base_playlist_id: string | null;
  // Overlay widgets
  overlay_clock_enabled: boolean;
  overlay_clock_position: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
  overlay_clock_format: '12h' | '24h';
  overlay_weather_enabled: boolean;
  overlay_weather_position: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
  overlay_weather_location: string | null;
  overlay_weather_units: 'metric' | 'imperial';
  // Public-safety / weather alerts overlay (Environment Canada)
  alerts_enabled: boolean;
  alerts_severity_min: 'minor' | 'moderate' | 'severe' | 'extreme';
  alerts_current_id: string | null;
  alerts_current_text: string | null;
  alerts_last_polled_at: string | null;
  // Overcast dimming (modulates day brightness by current cloud cover)
  dim_on_overcast_enabled: boolean;
  dim_max_pct: number;
  last_cloud_cover_pct: number | null;
  last_dim_applied_pct: number | null;
  // Full-page weather widget (slots into base rotation as a whole page)
  weather_page_enabled: boolean;
  weather_page_duration_ms: number;
  weather_page_location: string | null;
  // Ownership: shop-api.clients.id / projects.id (null = Holm-owned)
  owner_client_id: number | null;
  owner_project_id: number | null;
  created_at: string;
  updated_at: string;
}

export interface DeviceStatus {
  online: boolean;
  brightness: number;
  temperatureC?: number;
  currentPlaylistId?: string;
  uptimeSec?: number;
  // Surfaced from VNNOX on status fetch so callers (and the auto-populate
  // logic on the backend) can pick up screen geometry without an extra call.
  widthPx?: number;
  heightPx?: number;
}

export interface Media {
  id: string;
  organization_id: string;
  filename: string;
  original_name: string;
  mime_type: string;
  size_bytes: string;
  duration_ms: number | null;
  storage_url: string;
  thumbnail_url: string | null;
  created_at: string;
}

/**
 * Media row decorated with reference counts. Returned by /media/duplicates so
 * the UI can disable delete on rows that are still in use (playlist_items has
 * ON DELETE RESTRICT — server-side delete would 409).
 */
export interface MediaWithUsage extends Media {
  usage: {
    playlist_items: number;
    rentals: number;
  };
}

export interface PlaylistThumbnail {
  storage_url: string;
  thumbnail_url: string | null;
  mime_type: string;
}

export interface Playlist {
  id: string;
  organization_id: string;
  name: string;
  description: string | null;
  loop: boolean;
  created_at: string;
  updated_at: string;
  items?: PlaylistItem[];
  /** Inline previews of the first few items, returned by GET /api/playlists. */
  thumbnails?: PlaylistThumbnail[];
}

export interface PlaylistItem {
  id: string;
  playlist_id: string;
  media_id: string;
  position: number;
  duration_ms: number;
  transition: string;
}

export interface LogEntry {
  id: string;
  ts: string;
  level: 'debug' | 'info' | 'warn' | 'error';
  source: string;
  device_id: string | null;
  organization_id: string | null;
  message: string;
  details: Record<string, unknown> | null;
}

export interface AuthUser {
  id: string;
  username: string;
  role: Role;
  organizationId: string | null;
}

export interface ManagedUser {
  id: string;
  username: string;
  role: Role;
  organization_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface UserInvite {
  id: string;
  organization_id: string;
  email: string;
  role: Role;
  expires_at: string;
  created_by: string | null;
  created_at: string;
  accepted_at: string | null;
}

/**
 * Returned from POST /users/invites and POST /users/invites/:id/resend.
 * Carries the same fields as UserInvite plus the live email-delivery
 * outcome from the most recent send (not persisted, only meaningful on
 * the immediate response).
 */
export interface UserInviteSendResult extends UserInvite {
  emailDelivered: boolean;
  emailError?: string;
}

export interface InviteLookup {
  email: string;
  role: Role;
  organizationName: string;
  expiresAt: string;
}

export interface LoginResponse {
  token: string;
  user: AuthUser;
}

export interface SignupResponse extends LoginResponse {
  organization: Organization;
}

// --- Ad-rental marketplace ---

export interface RentableDisplay {
  id: string;
  name: string;
  model: string | null;
  location: string | null;
  width_px: number | null;
  height_px: number | null;
  daily_rate: string | null;
  weekly_rate: string | null;
  monthly_rate: string | null;
  rental_currency: string;
  is_rentable: boolean;
  max_ads?: number;
  ad_slot_seconds?: number;
}

export interface RentableDisplayDetail extends RentableDisplay {
  bookedWindows: { start_date: string; end_date: string }[];
}

export type RentalStatus =
  | 'pending_payment'
  | 'pending_review'
  | 'approved'
  | 'active'
  | 'expired'
  | 'rejected'
  | 'cancelled';

export interface PublicRentalStatus {
  id: string;
  status: RentalStatus;
  advertiser_name: string;
  advertiser_email: string;
  start_date: string | null;
  end_date: string | null;
  start_time: string;
  end_time: string;
  amount_cents: number;
  currency: string;
  artwork_warnings: string[];
  paid_at: string | null;
  review_notes: string | null;
  fit_mode: 'contain' | 'cover';
  device_name: string;
  device_width_px: number | null;
  device_height_px: number | null;
  storage_url: string | null;
  media_mime: string | null;
}

export interface AdminRental extends PublicRentalStatus {
  device_id: string;
  contract_id: string | null;
  advertiser_phone: string | null;
  advertiser_business: string | null;
  advertiser_notes: string | null;
  duration_unit: 'day' | 'week' | 'month';
  duration_count: number;
  duration_days: number;
  payment_provider: string | null;
  payment_reference: string | null;
  media_id: string | null;
  device_location: string | null;
  artwork_url: string | null;
  artwork_mime: string | null;
  qbo_receipt_id: string | null;
  vnnox_program_id: string | null;
  published_at: string | null;
  publish_error: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateRentalResponse {
  id: string;
  status: RentalStatus;
  endDate: string;
  amountCents: number;
  currency: string;
  paymentInstructions: string;
}

export interface ArtworkUploadResponse {
  ok: boolean;
  mediaId: string;
  warnings: string[];
  dimensions: { width: number; height: number } | null;
  artworkUrl: string;
}

/** Long-lived API key (for scripts/automation). `key` is present only right after creation. */
export interface ApiKey {
  id: string;
  name: string;
  key_prefix: string;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
  key?: string;
}
