/**
 * The API agreed between the pages and the server. Types only.
 *
 * Instants are ISO 8601 UTC strings. LocalDate is 'YYYY-MM-DD' and LocalTime
 * 'HH:MM' in the studio's timezone (Europe/Istanbul). Money is integer kuruş,
 * KDV included. Ids are opaque strings. Weekday: 1 = Monday ... 7 = Sunday.
 * Every failure has the body ApiError. A 204 has no body.
 * 'admin' routes: 401 without a session, 403 for staff.
 */
export type Lang = 'en' | 'tr';
export type LocalDate = string;
export type LocalTime = string;
export type Instant = string;
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type Role = 'staff' | 'admin';
export type BookingStatus = 'confirmed' | 'checked_in' | 'completed' | 'no_show' | 'cancelled';

export type ErrorCode =
  | 'invalid_input' // 400, with fields
  | 'unauthenticated' // 401
  | 'invalid_credentials' // 401
  | 'forbidden' // 403, also a failed same-origin check
  | 'not_found' // 404, also a wrong code, email or token
  | 'slot_taken' // 409
  | 'slot_unavailable' // 409, outside hours, notice, window or grid
  | 'cutoff_passed' // 409
  | 'invalid_transition' // 409
  | 'has_bookings' // 409
  | 'in_use' // 409
  | 'email_in_use' // 409
  | 'last_admin' // 409
  | 'setup_done' // 409
  | 'email_not_configured' // 409
  | 'email_failed' // 502
  | 'rate_limited' // 429
  | 'server_error'; // 500

export type ApiError = {
  error: {
    code: ErrorCode;
    fields?: Record<string, 'required' | 'invalid' | 'too_long' | 'too_short'>;
    /** With has_bookings from new working hours or time off: every visit that still needs a choice. */
    visits?: AffectedVisit[];
  };
};

export type LocalizedText = { en: string; tr: string };
export type TimeRange = { start: LocalTime; end: LocalTime };

// ---------- Public ----------

export type Category = { id: string; name: LocalizedText; sortOrder: number };
export type Service = {
  id: string;
  categoryId: string;
  name: LocalizedText;
  description: LocalizedText;
  durationMinutes: number;
  priceKurus: number;
};
export type Specialist = { id: string; name: string; title: LocalizedText; serviceIds: string[] };
export type BusinessHours = { weekday: Weekday; closed: boolean; open: LocalTime | null; close: LocalTime | null };
export type BookingRules = {
  slotIntervalMinutes: number;
  minNoticeHours: number;
  windowDays: number;
  changeCutoffHours: number;
};
export type Business = {
  name: string;
  tagline: LocalizedText;
  address: string;
  phone: string | null;
  email: string | null;
  timezone: string;
};

/** GET /api/studio -> 200. Active categories, services and specialists only. */
export type StudioResponse = {
  business: Business;
  hours: BusinessHours[];
  rules: BookingRules;
  categories: Category[];
  services: Service[];
  specialists: Specialist[];
  today: LocalDate;
};

/** GET /api/availability/days?serviceId=&staffId=<id|any>&from=&to= (62 days at most) -> 200 */
export type AvailableDaysResponse = { days: LocalDate[] };

/** GET /api/availability?serviceId=&staffId=<id|any>&date= -> 200 */
export type SlotsResponse = { date: LocalDate; slots: Slot[] };
export type Slot = { startsAt: Instant; time: LocalTime };

/** POST /api/bookings -> 201 CreateBookingResponse */
export type CreateBookingRequest = {
  serviceId: string;
  staffId: string | 'any';
  startsAt: Instant;
  name: string;
  email: string;
  phone: string;
  note?: string;
  lang: Lang;
};
export type CreateBookingResponse = {
  booking: ClientBooking;
  manageToken: string;
  manageUrl: string;
  /** True only when a mail account is set up and a confirmation was queued. */
  emailQueued: boolean;
};

/** What the client's private link shows. */
export type ClientBooking = {
  code: string;
  status: BookingStatus;
  serviceId: string;
  serviceName: LocalizedText;
  staffId: string;
  staffName: string;
  startsAt: Instant;
  endsAt: Instant;
  durationMinutes: number;
  priceKurus: number;
  clientName: string;
  /** False after the cutoff or once the visit is no longer confirmed. */
  canChange: boolean;
  changeUntil: Instant;
};

/** POST /api/bookings/lookup -> 200 LookupBookingResponse; 404 for any mismatch */
export type LookupBookingRequest = { code: string; email: string };
export type LookupBookingResponse = { manageToken: string };

/**
 * These four need the header x-booking-token: <manageToken>.
 * GET /api/bookings/manage -> 200 ManageBookingResponse
 * POST /api/bookings/manage/cancel (no body) -> 200 ManageBookingResponse
 */
export type ManageBookingResponse = { booking: ClientBooking; emailQueued?: boolean };
/** POST /api/bookings/manage/reschedule -> 200 ManageBookingResponse */
export type RescheduleRequest = { staffId: string | 'any'; startsAt: Instant };
/**
 * GET /api/bookings/manage/slots?staffId=<id|any>&date= -> 200 SlotsResponse
 * Ignores the booking's own time when finding free slots.
 */
export type ManageSlotsResponse = SlotsResponse;

// ---------- Sign-in ----------

export type SessionUser = { id: string; name: string; email: string; role: Role; staffId: string | null };

/** GET /api/auth/setup -> 200 */
export type SetupStatusResponse = { setupNeeded: boolean };
/** POST /api/auth/setup -> 201 SessionResponse and the session cookie; 409 setup_done */
export type SetupRequest = { name: string; email: string; password: string };
/** POST /api/auth/signin -> 200 SessionResponse and the session cookie */
export type SignInRequest = { email: string; password: string };
/** GET /api/auth/session -> 200 SessionResponse; 401 */
export type SessionResponse = { user: SessionUser };
/** POST /api/auth/signout (no body) -> 204 */
export type SignOutResponse = void;
/**
 * POST /api/auth/invite -> 200 SessionResponse and the session cookie. Password: 10 characters or more.
 * Takes the token of an invitation and of a password link alike; both open APP_URL/invite#token.
 */
export type AcceptInviteRequest = { token: string; password: string };
/** GET /api/auth/reset -> 200. False while no mail account is set up: then an administrator makes the link. */
export type PasswordResetStatusResponse = { byEmail: boolean };
/**
 * POST /api/auth/reset -> 204, the same whether or not the account exists; 409 email_not_configured.
 * Emails a link that works once, for 1 hour.
 */
export type RequestPasswordResetRequest = { email: string; lang: Lang };

// ---------- Staff (a session; staff reach only their own records) ----------

export type StaffBooking = {
  id: string;
  code: string;
  status: BookingStatus;
  serviceName: LocalizedText;
  staffId: string;
  staffName: string;
  clientId: string;
  clientName: string;
  clientPhone: string;
  clientEmail: string;
  note: string | null;
  startsAt: Instant;
  endsAt: Instant;
  priceKurus: number;
  /** The statuses this visit can move to now. */
  allowedStatuses: BookingStatus[];
};

/**
 * GET /api/staff/schedule?from=&to=&staffId= (31 days at most) -> 200
 * staffId is for admins; left out, an admin gets everyone.
 */
export type ScheduleResponse = {
  bookings: StaffBooking[];
  timeOff: TimeOff[];
  specialists: { id: string; name: string }[];
};

/**
 * PATCH /api/staff/bookings/{id}/status -> 200 StaffBookingResponse
 * confirmed -> checked_in, completed, no_show, cancelled
 * checked_in -> confirmed, completed, cancelled
 * completed -> checked_in; no_show -> confirmed; cancelled is final.
 * no_show and completed only once the visit has started.
 */
export type UpdateStatusRequest = { status: BookingStatus };
export type StaffBookingResponse = { booking: StaffBooking };

export type WorkDay = { weekday: Weekday; ranges: TimeRange[] };
export type TimeOff = {
  id: string;
  staffId: string;
  startsAt: Instant;
  endsAt: Instant;
  reason: string | null;
};
/** GET /api/staff/availability?staffId= -> 200. staffId is for admins; default is one's own. */
export type StaffAvailabilityResponse = { staffId: string; staffName: string; week: WorkDay[]; timeOff: TimeOff[] };
/** An upcoming visit that a change of hours or time off leaves uncovered. */
export type AffectedVisit = {
  booking: StaffBooking;
  /** Who offers the service and is free at that time. */
  specialists: { id: string; name: string }[];
};
/**
 * What to do with one affected visit. 'keep' leaves it where it is and is for working hours only;
 * 'reassign' gives it to one of its specialists at the same time.
 */
export type VisitChoice =
  | { bookingId: string; action: 'keep' | 'cancel' }
  | { bookingId: string; action: 'reassign'; staffId: string };
/**
 * PUT /api/staff/availability -> 200 StaffAvailabilityResponse. Replaces the week.
 * 409 has_bookings with visits, and nothing saved, while an affected visit has no choice
 * or its choice is no longer possible. The choices and the week are saved together.
 */
export type UpdateWorkHoursRequest = { staffId?: string; week: WorkDay[]; choices?: VisitChoice[] };
/** POST /api/staff/time-off -> 201 TimeOffResponse; 409 has_bookings with visits, as for working hours. Local start and end. */
export type CreateTimeOffRequest = {
  staffId?: string;
  startDate: LocalDate;
  startTime: LocalTime;
  endDate: LocalDate;
  endTime: LocalTime;
  reason?: string;
  /** 'keep' is refused here: nobody is there for the visit. */
  choices?: VisitChoice[];
};
export type TimeOffResponse = { timeOff: TimeOff };
/** DELETE /api/staff/time-off/{id} -> 204 */
export type DeleteTimeOffResponse = void;

// ---------- Admin ----------

/** GET /api/admin/dashboard?date= -> 200 */
export type DashboardResponse = {
  date: LocalDate;
  /** Completed visits. */
  revenueKurus: number;
  /** Confirmed and checked-in visits. */
  expectedKurus: number;
  /** Visits that were not cancelled. */
  bookingCount: number;
  statusCounts: Record<BookingStatus, number>;
  occupancy: Occupancy;
  /** The seven days that end on date. */
  trend: { date: LocalDate; revenueKurus: number; bookingCount: number; occupancyPercent: number }[];
  specialists: ({ staffId: string; name: string; bookingCount: number } & Occupancy)[];
  bookings: StaffBooking[];
};
export type Occupancy = { bookedMinutes: number; availableMinutes: number; percent: number };

export type AdminService = Service & { active: boolean };
/** GET /api/admin/catalog -> 200 */
export type CatalogResponse = { categories: Category[]; services: AdminService[] };
/** POST /api/admin/categories -> 201; PATCH /api/admin/categories/{id} -> 200; both CategoryResponse */
export type CategoryInput = { name: LocalizedText; sortOrder: number };
export type CategoryResponse = { category: Category };
/** DELETE /api/admin/categories/{id} -> 204; 409 in_use while it holds services */
export type DeleteCategoryResponse = void;
/** POST /api/admin/services -> 201; PATCH /api/admin/services/{id} (whole input) -> 200; both ServiceResponse */
export type ServiceInput = {
  categoryId: string;
  name: LocalizedText;
  description: LocalizedText;
  durationMinutes: number;
  priceKurus: number;
  active: boolean;
};
export type ServiceResponse = { service: AdminService };

export type AdminStaff = Specialist & {
  active: boolean;
  /** All seven days from Monday; a day off has no ranges. */
  week: WorkDay[];
  /** Null until an invite was made. */
  login: { email: string; role: Role; status: 'invited' | 'active' } | null;
};
/** GET /api/admin/staff -> 200. Also lists sign-ins that belong to no specialist. */
export type AdminStaffResponse = {
  staff: AdminStaff[];
  otherUsers: { id: string; name: string; email: string; role: Role }[];
};
/** POST /api/admin/staff -> 201; PATCH /api/admin/staff/{id} (whole input) -> 200; both StaffMemberResponse. Deactivating with upcoming visits: 409 has_bookings */
export type StaffInput = { name: string; title: LocalizedText; serviceIds: string[]; active: boolean };
export type StaffMemberResponse = { staff: AdminStaff };
/**
 * POST /api/admin/staff/{id}/invite -> 201. The link is shown once: APP_URL/invite#token
 * For someone who already signs in it is a password link: it works for a day at most, and role is
 * ignored, since only PATCH /api/admin/staff/{id}/role changes the role of a sign-in.
 */
export type InviteStaffRequest = { email: string; role: Role };
export type InviteStaffResponse = { inviteUrl: string; expiresAt: Instant };
/** POST /api/admin/users/{id}/reset (no body) -> 201. The same password link for one of otherUsers. */
export type ResetUserPasswordResponse = InviteStaffResponse;
/** DELETE /api/admin/staff/{id}/invite -> 204. Revokes a pending invite. */
export type RevokeInviteResponse = void;
/** PATCH /api/admin/staff/{id}/role -> 200 StaffMemberResponse; 409 last_admin */
export type UpdateRoleRequest = { role: Role };

export type ClientSummary = {
  id: string;
  name: string;
  email: string;
  phone: string;
  visitCount: number;
  lastVisitAt: Instant | null;
  nextVisitAt: Instant | null;
};
/** GET /api/admin/clients?q=&page= (page from 1) -> 200 */
export type ClientsResponse = { clients: ClientSummary[]; total: number; page: number; pageSize: number };
/** GET /api/admin/clients/{id} -> 200 */
export type ClientDetailResponse = { client: ClientSummary; bookings: StaffBooking[] };
/** PATCH /api/admin/clients/{id} -> 200 ClientDetailResponse */
export type UpdateClientRequest = { name: string; email: string; phone: string };
/** DELETE /api/admin/clients/{id} -> 204. Erases personal details, keeps visits; 409 has_bookings when visits are upcoming */
export type EraseClientResponse = void;

/** GET /api/admin/settings -> 200; PUT /api/admin/settings with SettingsInput -> 200 SettingsResponse */
export type SettingsInput = {
  business: Omit<Business, 'timezone'>;
  hours: BusinessHours[];
  rules: BookingRules;
};
export type SettingsResponse = SettingsInput & { timezone: string };

/** GET /api/admin/email -> 200; PUT /api/admin/email with EmailSettingsInput -> 200; both EmailSettingsResponse. DELETE /api/admin/email -> 204 */
export type EmailSettingsInput = {
  host: string;
  port: 465 | 587;
  username: string;
  /** Left out, the saved password stays. Required when host, port or username differs from what is saved. */
  password?: string;
  fromAddress: string;
  reminderHours: number;
};
export type EmailSettingsResponse = {
  configured: boolean;
  settings: (Omit<EmailSettingsInput, 'password'> & { hasPassword: boolean }) | null;
  failedCount: number;
};
/** POST /api/admin/email/test (no body) -> 200. Sends to the signed-in admin; 409 email_not_configured, 502 email_failed */
export type EmailTestResponse = { sentTo: string };

/** GET /api/admin/audit?page= -> 200, newest first */
export type AuditResponse = { entries: AuditEntry[]; total: number; page: number; pageSize: number };
export type AuditAction =
  | 'admin_created'
  | 'invite_created'
  | 'invite_revoked'
  | 'role_changed'
  | 'staff_deactivated'
  | 'service_deactivated'
  | 'category_deleted'
  | 'booking_status_changed'
  | 'booking_cancelled'
  | 'time_off_deleted'
  | 'client_erased'
  | 'settings_changed'
  | 'email_settings_changed'
  | 'signed_in'
  | 'password_set'
  | 'booking_reassigned'
  | 'work_hours_changed';
export type AuditEntry = {
  id: string;
  at: Instant;
  /** 'client' when a client cancelled through the private link. */
  actorName: string;
  action: AuditAction;
  /** A name or booking code, never contact details. */
  subject: string;
};
