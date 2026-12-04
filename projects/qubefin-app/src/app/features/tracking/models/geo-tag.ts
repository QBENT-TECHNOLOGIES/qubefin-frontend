import { DpdRange } from '../utils/dpd';
import { GeoPoint, SortDirection } from './geo';

export type GeoTagKind = 'Branch' | 'GroupCentre' | 'Member' | 'OdMember' | 'EmployeeHome';

export interface GeoTagChange {
  location: GeoPoint;
  radiusMeters: number;
  changedByName: string;
  changedAt: string;
  reason: string | null;
}

/**
 * One row of the Geo Tags page (E1, `POST tracking-api/geo-tags/search`, paged; names as the API sends them).
 * There is no separate geo-tag id: `refId` (the branch, group, member or employee) identifies it.
 */
export interface GeoTag {
  kind: GeoTagKind;
  /** Id of the underlying entity (branch, group, member, employee); also the row's key. */
  refId: string;
  name: string;
  /** Loan account no, group code, employee code, branch code… */
  refCode: string;
  branchId: string;
  branchName: string;
  address: string | null;
  location: GeoPoint | null;
  /** Match radius in metres; for a `Branch` the operating radius in metres. */
  radiusMeters: number;
  /** Photo captured at tagging time (e.g. borrower + co-borrower in front of the residence). */
  photoUrl: string | null;
  /** Mapped Credit Officer of a group, member or OD member (null for branches and employee homes). Added 1 Dec 2026. */
  fieldOfficerName?: string | null;
  fieldOfficerCode?: string | null;
  /** Group of a member or OD member (null for other kinds). Added 1 Dec 2026. */
  groupCode?: string | null;
  groupName?: string | null;
  /** Contract rule 3.2.13; **not sent by E1 yet** (13 Nov 2026). While absent the page shows no verification state. */
  verified?: boolean;
  taggedByName: string | null;
  taggedAt: string | null;
  /** Location changes; **not sent by E1 yet** (13 Nov 2026). */
  history?: GeoTagChange[];
}

/** E1 sort column. Only `name` is confirmed so far (19 Nov 2026). */
export type GeoTagSortOn = 'name';

/**
 * E1 request (`POST geo-tags/search`; was `GET geo-tags?…`, changed 19 Nov 2026 for paging).
 * Answers `PagedResult<GeoTag>` (`{ items, totalRecords }`, the same shape as `groups/search`).
 */
export interface GeoTagSearchRequest {
  kind: GeoTagKind;
  /** Name or code. */
  searchText: string | null;
  /** Branch filter; null = every branch in the caller's scope. */
  organizationUnitId: string | null;
  /** true = only places with no location yet. */
  onlyUntagged: boolean;
  /** Places mapped to this Credit Officer (groups, members, OD members); null = any. Added 1 Dec 2026. */
  coId: string | null;
  /** Members / OD members of this group; null = any. Added 1 Dec 2026. */
  groupId: string | null;
  sortOn: GeoTagSortOn;
  sortDirection: SortDirection;
  pageIndex: number;
  pageSize: number;
}

export interface UpdateGeoTagRequest {
  location: GeoPoint;
  radiusMeters: number;
  reason: string;
}

/**
 * Light view of one place, for the task picker (B5a list items, B5b map pins, B5c selections; names as the API sends
 * them). No photo or history. A member who is currently overdue is returned once, as `OdMember`.
 * Since Dec 2026 the list (B5a) and "Select all" (B5c with no area) also return places that are **not geo-tagged**,
 * with `location: null`: they can get a task from the list. The map (B5b) and area selections only have geo-tagged places.
 */
export interface GeoTagPoint {
  id: string;
  kind: GeoTagKind;
  refId: string;
  name: string;
  refCode: string;
  organizationUnitId: string;
  /** Optional (B5 is slimmed for large branches): the web takes the name from `organization-units` when absent. */
  branchName?: string | null;
  address: string | null;
  /** null = not geo-tagged yet (list only; never on the map). */
  location: GeoPoint | null;
  /** Match radius a task at this place gets (arrival / completion photo must be within it). */
  taskLocationMatchInMeters: number;
  /**
   * The geo-tag has been verified (done from the mobile app). A group, member or OD member whose location is not verified
   * shows a "Location Not Verified" badge in the task picker, as a warning only: since Dec 2026 it can be put in a job
   * (the task carries the unverified location). false when there is no location.
   */
  verified: boolean;
  /**
   * Mapped Credit Officer of the group / member (set when it was introduced in the system); null for other kinds or
   * when none is mapped. **Filter only**: anyone allowed by the job rules can still be given a task here.
   */
  creditOfficerId: string | null;
  creditOfficerName: string | null;
  /** Members and OD members: the group they are mapped to (null for groups and other kinds). */
  groupId: string | null;
  groupName: string | null;
  /** OD members only (Loan Status Report): days past due. */
  dpd: number | null;
  /** OD members only: overdue amount (₹). */
  overdueAmount: number | null;
  /** Who captured the location (mobile app) and when. Not used by the picker; may be left out of B5 to keep it light. */
  taggedByName?: string | null;
  taggedAt?: string | null;
}

/** v1 (`GET v1/geo-tags/points`): the whole branch in one answer. Retired from the web on 1 Dec 2026 (B5a/B5b/B5c below). */
export interface GeoTagPointsResponse {
  points: GeoTagPoint[];
  /** Per kind: places in the branch with no geo-tag yet (v1 only; since Dec 2026 they can get a task from the list). */
  untaggedByKind: Partial<Record<GeoTagKind, number>>;
}

// ---------------------------------------------------------------------------------------------
// Task picker, server-side (1 Dec 2026): B5a list, B5b map, B5c select. One filter body for all three,
// so the list, the map and the selection always agree. See the "Geo-tag points API split" spec.
// ---------------------------------------------------------------------------------------------

export type GeoTagVerification = 'All' | 'Verified' | 'NotVerified';
/** `Tagged` = has a location; `Untagged` = not geo-tagged yet. B5b and area selections always behave as `Tagged`. */
export type GeoTagPresence = 'All' | 'Tagged' | 'Untagged';
/** `Selectable` = Available + Warned; `Available` = Available only. */
export type GeoTagAvailabilityFilter = 'All' | 'Selectable' | 'Available';
export type PlaceAvailabilityState = 'Available' | 'Warned' | 'Blocked';
/** `LocationNotVerified` is no longer sent (Dec 2026: an unverified place can get a task); kept so an old answer still reads. */
export type PlaceAvailabilityReason = 'LocationNotVerified' | 'AlreadyInJob' | 'PendingWithAssignee' | 'PendingWithOthers';

export interface PlacePendingWith {
  assigneeId?: string;
  assigneeName: string;
  jobId?: string;
  jobCode: string;
}

/** Can the place take its task for the job being built (rule 3.2.3, checked on the server)? */
export interface PlaceAvailability {
  state: PlaceAvailabilityState;
  reason: PlaceAvailabilityReason | null;
  /** Up to 3 people who have the same task pending here (empty when Available). */
  pendingWith: PlacePendingWith[];
}

/** The filter body shared by B5a, B5b and B5c. Only `organizationUnitId` is required. */
export interface GeoTagPointFilter {
  organizationUnitId: string;
  kinds: GeoTagKind[];
  /** Words, AND-ed: name, code, loan account, address, group, Credit Officer name / code. */
  searchText: string | null;
  creditOfficerId: string | null;
  groupId: string | null;
  /** OD members only; other kinds are unaffected. */
  dpdRange: DpdRange | null;
  verification: GeoTagVerification;
  /** Geo-tagged or not (Dec 2026). Optional for older servers: missing = `All`. */
  tagging?: GeoTagPresence;
  availability: GeoTagAvailabilityFilter;
  /** The job's assignee and dates (yyyy-MM-dd), for availability. */
  assigneeId: string | null;
  startDate: string | null;
  endDate: string | null;
  /** Add tasks: places already in this job come back Blocked (AlreadyInJob). */
  jobId: string | null;
}

/** A place in the picker list or on its map (B5a item / B5b pin). */
export interface PickerPlace extends GeoTagPoint {
  /** OD members: loan account number. Not sent on map pins. */
  loanAccountNo?: string | null;
  creditOfficerCode?: string | null;
  availability: PlaceAvailability;
}

export type PickerSortOn = 'default' | 'name' | 'refCode' | 'dpd' | 'overdueAmount';

/** B5a, `POST v2/geo-tags/points/search`. */
export interface GeoTagPointSearchRequest extends GeoTagPointFilter {
  pageIndex: number;
  /** 1–100. */
  pageSize: number;
  sortOn: PickerSortOn;
  sortDirection: SortDirection;
  /** Send true on page 0 / after a filter change, false when only the page changes. */
  includeSummary: boolean;
}

/** Facet counts: each one applies every filter except its own. */
export interface GeoTagPointSummary {
  /** Every matching place, geo-tagged or not. */
  countByKind: Partial<Record<GeoTagKind, number>>;
  /** The part of `countByKind` that is not geo-tagged (in the list, not on the map). */
  untaggedByKind: Partial<Record<GeoTagKind, number>>;
  countByDpdRange: Partial<Record<DpdRange, number>>;
  countByState: Partial<Record<PlaceAvailabilityState, number>>;
  notVerifiedCount: number;
  creditOfficers: { id: string; name: string; employeeCode: string | null; count: number }[];
}

export interface GeoTagPointSearchResponse {
  items: PickerPlace[];
  totalRecords: number;
  summary: GeoTagPointSummary | null;
}

export interface GeoBounds {
  south: number;
  west: number;
  north: number;
  east: number;
}

/** B5b, `POST geo-tags/points/map`. */
export interface GeoTagPointMapRequest extends GeoTagPointFilter {
  bounds: GeoBounds;
  /** Google Maps zoom 0–22. */
  zoom: number;
  /** 1–2000: above this many places in bounds the answer is clusters (pins always from zoom 17). */
  maxPoints: number;
}

export interface GeoTagPointCluster {
  /** `zoom:row:col`, stable between calls. */
  key: string;
  /** Average of the cluster's places. */
  position: GeoPoint;
  count: number;
  countByKind: Partial<Record<GeoTagKind, number>>;
  selectableCount: number;
  /** Extent of the cluster's places (zoom to it on click). */
  bounds: GeoBounds;
}

export interface GeoTagPointMapResponse {
  mode: 'Points' | 'Clusters';
  totalInBounds: number;
  /** More pins matched than `maxPoints` (zoom >= 17 only). */
  truncated: boolean;
  points: PickerPlace[];
  clusters: GeoTagPointCluster[];
}

/** B5c, `POST geo-tags/points/select`: no area = Select all; `bounds` = Select in view; `polygon` = Draw area. Never both. */
export interface GeoTagPointSelectRequest extends GeoTagPointFilter {
  bounds?: GeoBounds | null;
  /** 3–200 points. */
  polygon?: GeoPoint[] | null;
  /** 1–2000. */
  limit: number;
}

/** A selectable place with just enough to become a task (B5c item); also what the picker keeps for each ticked place. */
export interface SelectablePlace {
  id: string;
  kind: GeoTagKind;
  refId: string;
  name: string;
  refCode: string;
  /** null = not geo-tagged (only from "Select all" with no area). */
  location: GeoPoint | null;
  taskLocationMatchInMeters: number;
  availability: PlaceAvailability;
}

export interface GeoTagPointSelectResponse {
  items: SelectablePlace[];
  /** Every selectable match; `truncated` when more than `limit`. */
  total: number;
  truncated: boolean;
}

/**
 * Employee list for Employee Visit tasks (Dec 2026): `POST tracking-api/geo-tags/employees/search`.
 * The assignee goes to the employee's home; completing the visit records its location. Paged.
 */
export interface EmployeeGeoTagSearchRequest {
  /** Name or employee code. */
  searchText: string | null;
  /** false = employees whose home location is not recorded yet (default in the picker); true = already recorded. */
  isLocationTagged: boolean;
  pageIndex: number;
  pageSize: number;
}

/**
 * One employee in that list; names as the API sends them (checked against the backend, 4 Dec 2026).
 * Answered as `PagedResult<EmployeeGeoTag>` (`{ items, totalRecords }`).
 * There is no branch id and no location: the web finds the branch by name (`organizationUnit`) in `organization-units`.
 */
export interface EmployeeGeoTag {
  /** Employee id; becomes the task's `originRefId`. */
  id: string;
  /** Employee code (may be null for incomplete records). */
  code: string | null;
  employeeName: string;
  designation: string | null;
  company: string | null;
  /** Name of the employee's unit: a branch ("Bamanhat Branch"), an area or "Head Office"; null when not set. */
  organizationUnit: string | null;
  mobileNo: string | null;
  presentAddress: string | null;
  /** The home location has been recorded. */
  isLocationAvailable: boolean;
}
