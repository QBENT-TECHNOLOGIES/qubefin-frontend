import { Component, OnDestroy, computed, effect, inject, input, model, output, signal, untracked } from '@angular/core';
import { GoogleMap, MapAdvancedMarker, MapCircle, MapPolyline } from '@angular/google-maps';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatTooltipModule } from '@angular/material/tooltip';
import {
  LucideClipboardCheck,
  LucideDynamicIcon,
  LucideIconData,
  LucideIndianRupee,
  LucideTarget,
  LucideUserRound,
  LucideUsers,
} from '@lucide/angular';
import { EMPTY, Observable, Subscription, expand, map, of, reduce, switchMap } from 'rxjs';
import { GeoPoint, TrackingBranch } from '../../../models/geo';
import {
  GeoBounds,
  GeoTagKind,
  GeoTagPointCluster,
  GeoTagPointFilter,
  GeoTagPointMapResponse,
  GeoTagPointSearchResponse,
  GeoTagPointSelectResponse,
  GeoTagPointSummary,
  GeoTagPresence,
  PickerPlace,
  PlaceAvailability,
  PlacePendingWith,
  SelectablePlace,
} from '../../../models/geo-tag';
import { JobTaskPoint, TaskTarget, TaskType } from '../../../models/job';
import { MapsLoaderService } from '../../../services/maps-loader.service';
import { PlacePickerService } from '../../../services/place-picker-service';
import { PlannedRoute, RoutingService, TRAVEL_MODE_LABEL, formatDuration } from '../../../services/routing.service';
import { DEFAULT_CENTER, distanceMeters, formatCoords } from '../../../utils/geo-utils';
import { LOCATION_NOT_VERIFIED, NO_LOCATION, PICKER_KINDS, PickerKind, defaultTypeFor, needsVerifiedLocation, targetKey } from '../../../utils/job-rules';
import { DPD_RANGES, DpdRange, dpdRangeOf } from '../../../utils/dpd';
import { MarkerContentCache, initials } from '../../../utils/marker-content';
import { TASK_TYPE } from '../../../utils/tracking-labels';
import { MapStatus } from '../../shared/map-status/map-status';

export type PlacePickerView = 'list' | 'map';
type DrawMode = 'add' | 'remove';
interface Px {
  x: number;
  y: number;
}
/** A place on the list or the map (B5a / B5b), or a ticked one (B5c shape). */
type AnyPlace = PickerPlace | SelectablePlace;
/** A place with a geo-tag: only these go on the map (a place that is not geo-tagged is picked from the list). */
type Located = AnyPlace & { location: GeoPoint };
const isLocated = <T extends AnyPlace>(p: T): p is T & { location: GeoPoint } => !!p.location;
/** A badge on the map: a server cluster (B5b, many places) or overlapping pins grouped here. */
interface MapGroup {
  key: string;
  position: GeoPoint;
  count: number;
  /** Places it holds, when grouped here (null for a server cluster). */
  members: Located[] | null;
  bounds: GeoBounds;
  title: string;
}

const VIEW_KEY = 'qfin.tracking.placePickerView';
/** Rows per B5a page (infinite scroll). */
const PAGE_SIZE = 50;
/** Above this many places in view, B5b answers clusters. */
const MAP_MAX_POINTS = 1500;
/** Cap of one B5c selection (Select all / in view / Draw area). */
const SELECT_LIMIT = 2000;
/** B5c takes at most 200 polygon points; a drawn path is thinned to this. */
const POLYGON_MAX = 200;
/**
 * When B5b sends pins, pins that would sit on top of each other are grouped here (click a group to zoom in):
 * within 44 px below ZOOMED_OUT, within 26 px (= touching pins) closer in, and never at street level.
 */
const ZOOMED_OUT = 12;
const GROUP_UNTIL_ZOOM = 17;
const SEARCH_DEBOUNCE_MS = 300;
const MAP_DEBOUNCE_MS = 300;
const PIN_FREE = '#64748B';
const PIN_BLOCKED = '#CBD5E1';
const HOME_COLOR = '#9333EA';
const TRIP_COLOR = '#2563EB';

export interface KindStyle {
  label: string;
  /** Task type the place becomes by default. */
  becomes: string;
  color: string;
  icon: LucideIconData;
  lucide: string;
}
export const KIND_STYLE: Record<PickerKind, KindStyle> = {
  GroupCentre: { label: 'Groups', becomes: 'Group Visit', color: TASK_TYPE.GroupVisit.color, icon: LucideUsers.icon, lucide: 'users' },
  Member: { label: 'Members', becomes: 'Member Visit', color: TASK_TYPE.MemberVisit.color, icon: LucideUserRound.icon, lucide: 'user-round' },
  OdMember: { label: 'OD members', becomes: 'OD Follow-up', color: TASK_TYPE.OdFollowUp.color, icon: LucideIndianRupee.icon, lucide: 'indian-rupee' },
};
const FIELD_ICON: Record<FieldPointType, LucideIconData> = { LeadSourcing: LucideTarget.icon, Survey: LucideClipboardCheck.icon };

export type FieldPointType = Extract<TaskType, 'LeadSourcing' | 'Survey'>;
/** A point picked on the map for lead sourcing or a survey (no geo-tagged place there). */
export interface FieldPointDraft {
  type: FieldPointType;
  name: string;
  location: GeoPoint;
  radiusMeters: number;
  notes: string | null;
}
/** Field-point tasks already in the list, shown on the map. */
export interface FieldPointMarker {
  key: string;
  type: FieldPointType;
  name: string;
  location: GeoPoint;
  radiusMeters: number;
}
const FIELD_RADIUS: Record<FieldPointType, number> = { LeadSourcing: 500, Survey: 200 };

function readView(): PlacePickerView {
  try {
    return localStorage.getItem(VIEW_KEY) === 'map' ? 'map' : 'list';
  } catch {
    return 'list';
  }
}

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

function toGeoBounds(b: google.maps.LatLngBounds, pad = 0): GeoBounds {
  const ne = b.getNorthEast();
  const sw = b.getSouthWest();
  const dLat = (ne.lat() - sw.lat()) * pad;
  const dLng = (ne.lng() - sw.lng()) * pad;
  return { south: round6(sw.lat() - dLat), west: round6(sw.lng() - dLng), north: round6(ne.lat() + dLat), east: round6(ne.lng() + dLng) };
}

/** Web-Mercator world pixel at zoom `z` (Google's tile maths), for grouping pins. */
function worldPx(p: GeoPoint, z: number): Px {
  const size = 256 * 2 ** z;
  const sin = Math.min(Math.max(Math.sin((p.lat * Math.PI) / 180), -0.9999), 0.9999);
  return { x: ((p.lng + 180) / 360) * size, y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size };
}

function boundsOf(points: GeoPoint[]): GeoBounds {
  return {
    south: Math.min(...points.map((p) => p.lat)),
    west: Math.min(...points.map((p) => p.lng)),
    north: Math.max(...points.map((p) => p.lat)),
    east: Math.max(...points.map((p) => p.lng)),
  };
}

/** Greedy grouping by on-screen distance: any pin closer than `radius` px to a group's first pin joins it. */
function groupOverlapping(places: Located[], z: number): { singles: Located[]; groups: Located[][] } {
  if (z >= GROUP_UNTIL_ZOOM) return { singles: places, groups: [] };
  const radius = z < ZOOMED_OUT ? 44 : 26;
  const px = places.map((p) => worldPx(p.location, z));
  const grid = new Map<string, number[]>();
  px.forEach((w, i) => {
    const key = `${Math.floor(w.x / radius)}:${Math.floor(w.y / radius)}`;
    const cell = grid.get(key);
    if (cell) cell.push(i);
    else grid.set(key, [i]);
  });
  const taken = new Uint8Array(places.length);
  const singles: Located[] = [];
  const groups: Located[][] = [];
  places.forEach((p, i) => {
    if (taken[i]) return;
    taken[i] = 1;
    const members = [p];
    const cx = Math.floor(px[i].x / radius);
    const cy = Math.floor(px[i].y / radius);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (const j of grid.get(`${cx + dx}:${cy + dy}`) ?? []) {
          if (taken[j] || Math.hypot(px[j].x - px[i].x, px[j].y - px[i].y) >= radius) continue;
          taken[j] = 1;
          members.push(places[j]);
        }
      }
    }
    if (members.length === 1) singles.push(p);
    else groups.push(members);
  });
  return { singles, groups };
}

const inBounds = (p: GeoPoint, b: GeoBounds) => p.lat >= b.south && p.lat <= b.north && p.lng >= b.west && p.lng <= b.east;

/** Ray casting, in screen pixels. */
function insidePolygon(x: number, y: number, poly: Px[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

function whoText(list: PlacePendingWith[]): string {
  const names = list.slice(0, 2).map((p) => `${p.assigneeName} (${p.jobCode})`).join(', ');
  return names + (list.length > 2 ? ` +${list.length - 2} more` : '');
}

/** The server's availability as a short phrase ("already pending with …", "also pending with …"), or null when Available. */
export function availabilityText(a: PlaceAvailability | null | undefined): string | null {
  if (!a) return null;
  switch (a.reason) {
    case 'LocationNotVerified':
      return LOCATION_NOT_VERIFIED;
    case 'AlreadyInJob':
      return 'already pending in this job';
    case 'PendingWithAssignee': {
      const p = a.pendingWith[0];
      return p ? `already pending with ${p.assigneeName} in ${p.jobCode}` : 'already pending with this person';
    }
    case 'PendingWithOthers':
      return a.pendingWith.length ? `also pending with ${whoText(a.pendingWith)}` : 'also pending with someone else';
    default:
      return a.state === 'Blocked' ? 'not available' : null;
  }
}

/** What the picker keeps for a ticked place (enough to build its task). */
export function toSelectable(p: AnyPlace): SelectablePlace {
  return { id: p.id, kind: p.kind, refId: p.refId, name: p.name, refCode: p.refCode, location: p.location, taskLocationMatchInMeters: p.taskLocationMatchInMeters, availability: p.availability };
}

/**
 * Picks the task points of one branch: groups, members and OD members, from a checklist or the map.
 * Since Dec 2026 the list also has places that are not geo-tagged ("Not geo-tagged" badge): they can be ticked and become
 * tasks with no location. The map only has geo-tagged places. A place whose location is not verified can be ticked too
 * ("Location Not Verified" badge, a warning only).
 * The task type follows from the place (group → Group Visit, member → Member Visit, OD member → OD Follow-up).
 *
 * Everything heavy runs on the server (1 Dec 2026), with one filter body for all three calls:
 *  - list: B5a `v2/geo-tags/points/search`, 50 rows a page with infinite scroll, plus the counts behind the chips;
 *  - map: B5b `geo-tags/points/map`, pins or server clusters for the visible area, reloaded when the map stops moving;
 *  - selecting many: B5c `geo-tags/points/select` for "Select all", "Select in view" and "Draw area".
 * Availability (rule 3.2.3: same person + overlapping job → locked; someone else → warning) comes with each place from
 * the server. Places already in the task list being built are locked here too.
 *
 * The selection keeps each ticked place's details, so it survives paging, filtering and switching views.
 * Clicking empty ground on the map drops a field point for lead sourcing or a survey. "Trip estimate" routes a round
 * trip from the branch through the selection. The assignee's pending tasks and home are shown for context.
 */
@Component({
  selector: 'qfin-place-multi-select',
  imports: [MatCheckboxModule, MatTooltipModule, LucideDynamicIcon, GoogleMap, MapAdvancedMarker, MapCircle, MapPolyline, MapStatus],
  templateUrl: './place-multi-select.html',
})
export class PlaceMultiSelect implements OnDestroy {
  readonly maps = inject(MapsLoaderService);
  private readonly api = inject(PlacePickerService);
  private readonly routing = inject(RoutingService);
  private readonly pins = new MarkerContentCache();
  private readonly clusterCache = new Map<string, HTMLElement>();

  readonly branch = input<TrackingBranch | null>(null);
  /** The job being built: its assignee and dates ([start, end], yyyy-MM-dd) decide each place's availability. */
  readonly assigneeId = input<string | null>(null);
  readonly window = input<[string, string] | null>(null);
  /** Add tasks: the job, so places already in it come back locked. */
  readonly jobId = input<string | null>(null);
  /** `targetKey`s of tasks already in the list being built (locked here, the server does not know them yet). */
  readonly takenKeys = input<ReadonlySet<string>>(new Set());
  /** Context: who will do the work, where they live and what they already have pending. */
  readonly assigneeName = input<string | null>(null);
  readonly assigneeHome = input<GeoPoint | null>(null);
  readonly assigneeTasks = input<JobTaskPoint[]>([]);
  /** Lead sourcing / survey points already added, shown on the map. */
  readonly fieldPoints = input<FieldPointMarker[]>([]);
  /** Ticked places (two-way), with what is needed to make their tasks. */
  readonly selected = model<SelectablePlace[]>([]);
  /** A field point confirmed on the map. */
  readonly addFieldPoint = output<FieldPointDraft>();

  readonly view = signal<PlacePickerView>(readView());
  /** The search box as typed; `searchQuery` follows it after a short pause. */
  readonly searchText = signal('');
  private readonly searchQuery = signal('');
  private searchTimer?: ReturnType<typeof setTimeout>;
  /** OD members' days-past-due range; null = all. */
  readonly dpdRange = signal<DpdRange | null>(null);
  readonly hiddenKinds = signal<ReadonlySet<PickerKind>>(new Set());
  /** Only places mapped to this Credit Officer; null = all. Filter only: anyone's place can be given to anyone. */
  readonly creditOfficerId = signal<string | null>(null);
  /** List only: geo-tagged or not. The map always has geo-tagged places only. */
  readonly tagging = signal<GeoTagPresence>('All');
  readonly showAssignee = signal(true);
  /** Map legend; collapsed by default so it never hides pins. */
  readonly showLegend = signal(false);
  readonly note = signal<string | null>(null);
  private noteTimer?: ReturnType<typeof setTimeout>;

  readonly PIN_FREE = PIN_FREE;
  readonly PIN_BLOCKED = PIN_BLOCKED;
  readonly HOME_COLOR = HOME_COLOR;
  readonly DPD_RANGES = DPD_RANGES;
  readonly LOCATION_NOT_VERIFIED = LOCATION_NOT_VERIFIED;
  readonly NO_LOCATION = NO_LOCATION;
  readonly TASK_TYPE = TASK_TYPE;
  readonly KIND_STYLE = KIND_STYLE;
  readonly PICKER_KINDS = PICKER_KINDS;
  readonly TRIP_COLOR = TRIP_COLOR;
  readonly SELECT_LIMIT = SELECT_LIMIT;
  readonly TRAVEL_MODE_LABEL = TRAVEL_MODE_LABEL;
  readonly formatDuration = formatDuration;
  readonly formatCoords = formatCoords;
  readonly fieldTypes: FieldPointType[] = ['LeadSourcing', 'Survey'];

  // ---------- Filter body (B5a, B5b and B5c) ----------

  readonly visibleKinds = computed(() => PICKER_KINDS.filter((k) => !this.hiddenKinds().has(k)));
  /**
   * The shared filter body; null until a branch is chosen. `kinds: []` = every kind switched off (nothing to load).
   * Compared by value, so the list and the map reload only when a filter really changes (not when a parent hands down
   * an equal but new `window` array, e.g. while typing in the job form).
   */
  readonly filterBody = computed<GeoTagPointFilter | null>(
    () => {
      const b = this.branch();
      if (!b) return null;
      const kinds = this.visibleKinds();
      const w = this.window();
      return {
        organizationUnitId: b.id,
        kinds: [...kinds],
        searchText: this.searchQuery() || null,
        creditOfficerId: this.creditOfficerId(),
        groupId: null,
        dpdRange: kinds.includes('OdMember') ? this.dpdRange() : null,
        verification: 'All',
        tagging: this.tagging(),
        availability: 'All',
        assigneeId: this.assigneeId(),
        startDate: w?.[0] ?? null,
        endDate: w?.[1] ?? null,
        jobId: this.jobId(),
      };
    },
    { equal: (a, b) => a === b || (!!a && !!b && JSON.stringify(a) === JSON.stringify(b)) },
  );

  // ---------- List (B5a) ----------

  readonly items = signal<PickerPlace[]>([]);
  readonly total = signal(0);
  readonly summary = signal<GeoTagPointSummary | null>(null);
  readonly listLoading = signal(false);
  readonly listError = signal<string | null>(null);
  private pageIndex = 0;
  private listSub?: Subscription;
  readonly hasMore = computed(() => this.items().length < this.total());

  readonly kindCount = (k: PickerKind) => this.summary()?.countByKind[k] ?? 0;
  readonly dpdCount = (r: DpdRange) => this.summary()?.countByDpdRange[r] ?? 0;
  readonly untaggedTotal = computed(() => PICKER_KINDS.reduce((s, k) => s + (this.summary()?.untaggedByKind[k] ?? 0), 0));
  readonly untaggedText = computed(() =>
    PICKER_KINDS.filter((k) => this.summary()?.untaggedByKind[k])
      .map((k) => `${this.summary()!.untaggedByKind[k]} ${KIND_STYLE[k].label.toLowerCase()}`)
      .join(', '),
  );
  /** Credit Officers mapped to the branch's places (facet: ignores the CO filter itself), by name. */
  readonly creditOfficerOptions = computed(() => [...(this.summary()?.creditOfficers ?? [])].sort((a, b) => a.name.localeCompare(b.name)));
  /** OD members are shown, so the days-past-due filter applies. */
  readonly hasDpd = computed(() => !this.hiddenKinds().has('OdMember') && this.kindCount('OdMember') > 0);
  /** Header counts for the current filters (server facets: they ignore the availability and verification filters). */
  readonly selectableTotal = computed(() => {
    const s = this.summary()?.countByState;
    return (s?.Available ?? 0) + (s?.Warned ?? 0);
  });
  readonly warnedTotal = computed(() => this.summary()?.countByState.Warned ?? 0);
  /** Can still be selected (warning only, Dec 2026). */
  readonly notVerifiedTotal = computed(() => this.summary()?.notVerifiedCount ?? 0);
  readonly unavailableTotal = computed(() => this.summary()?.countByState.Blocked ?? 0);
  readonly nothingInBranch = computed(() => {
    const s = this.summary();
    return !!s && PICKER_KINDS.every((k) => !s.countByKind[k]);
  });

  // ---------- Selection ----------

  readonly selectedIds = computed(() => new Set(this.selected().map((p) => p.id)));
  /** Ticked places with a geo-tag (on the map, in the trip estimate); the others are only in the list. */
  readonly selectedLocated = computed(() => this.selected().filter(isLocated));
  readonly selectedUnlocated = computed(() => this.selected().length - this.selectedLocated().length);
  /** Places already made into tasks in the list being built (the server still counts them as available). */
  readonly inListCount = computed(() => [...this.takenKeys()].filter((k) => /\|(GroupCentre|Member|OdMember):/.test(k)).length);
  readonly selecting = signal(false);

  // ---------- Field point (lead sourcing / survey) ----------
  readonly draft = signal<GeoPoint | null>(null);
  readonly draftType = signal<FieldPointType>('LeadSourcing');
  readonly draftName = signal('');
  readonly draftRadius = signal(FIELD_RADIUS.LeadSourcing);
  readonly draftNotes = signal('');
  readonly draftError = signal<string | null>(null);
  readonly fieldHint = signal(false);
  private radiusTouched = false;
  private markerClickedAt = 0;
  readonly draftContent = computed(() => this.pins.iconPin('__draft', FIELD_ICON[this.draftType()], TASK_TYPE[this.draftType()].color, { selected: true }));
  readonly draftCircle = computed<google.maps.CircleOptions>(() => {
    const c = TASK_TYPE[this.draftType()].color;
    return { strokeColor: c, strokeWeight: 1.5, fillColor: c, fillOpacity: 0.12, clickable: false };
  });
  /** Distance of the draft from the branch, when beyond its operating radius. */
  readonly draftOutside = computed(() => {
    const d = this.draft();
    const b = this.branch();
    if (!d || !b?.location) return null;
    const km = distanceMeters(d, b.location) / 1000;
    const limit = b.branchOperatingRadiusInKm;
    return km > limit ? { km, limit } : null;
  });
  readonly fieldMarkers = computed(() =>
    this.fieldPoints().map((f) => ({
      ...f,
      title: `${TASK_TYPE[f.type].label} · ${f.name} (in the list)`,
      content: this.pins.iconPin(`fp:${f.key}`, FIELD_ICON[f.type], TASK_TYPE[f.type].color, {}),
      circle: { strokeColor: TASK_TYPE[f.type].color, strokeWeight: 1, fillColor: TASK_TYPE[f.type].color, fillOpacity: 0.08, clickable: false } as google.maps.CircleOptions,
    })),
  );

  // ---------- Trip estimate ----------
  readonly trip = signal<{ ids: string[]; route: PlannedRoute } | null>(null);
  readonly tripLoading = signal(false);
  readonly tripError = signal<string | null>(null);
  /** The estimate only counts while the selection is unchanged. */
  readonly tripValid = computed(() => {
    const t = this.trip();
    if (!t) return null;
    const sel = new Set(this.selectedLocated().map((p) => p.id));
    return sel.size === t.ids.length && t.ids.every((id) => sel.has(id)) ? t : null;
  });
  /** Place id → visiting order (1-based) in the trip estimate. */
  readonly tripSeq = computed(() => {
    const t = this.tripValid();
    const map = new Map<string, number>();
    t?.route.order.forEach((stopIndex, i) => map.set(t.ids[stopIndex], i + 1));
    return map;
  });
  readonly tripLine = computed<google.maps.PolylineOptions>(() => ({ strokeColor: TRIP_COLOR, strokeOpacity: 0.85, strokeWeight: 5, clickable: false }));

  // ---------- Map (B5b) ----------

  readonly gmap = signal<google.maps.Map | null>(null);
  private overlay: google.maps.OverlayView | null = null;
  /** The exact visible area (Select in view), and the padded area + zoom asked of B5b. */
  readonly viewBounds = signal<GeoBounds | null>(null);
  private readonly viewport = signal<{ bounds: GeoBounds; zoom: number } | null>(null);
  private viewportKey = '';
  readonly mapData = signal<GeoTagPointMapResponse | null>(null);
  readonly mapLoading = signal(false);
  readonly mapError = signal<string | null>(null);
  private mapSub?: Subscription;
  private mapTimer?: ReturnType<typeof setTimeout>;

  readonly drawMode = signal<DrawMode | null>(null);
  readonly drawPath = signal<Px[]>([]);
  private drawing = false;
  readonly drawPoints = computed(() => this.drawPath().map((p) => `${p.x},${p.y}`).join(' '));

  readonly mapOptions: google.maps.MapOptions = {
    streetViewControl: false,
    mapTypeControl: false,
    fullscreenControl: false,
    clickableIcons: false,
    gestureHandling: 'greedy',
  };

  readonly center = computed(() => this.branch()?.location ?? DEFAULT_CENTER);
  readonly branchContent = this.pins.badge('__branch', 'BR', '#0F172A');
  /** The branch's operating radius (default 30 km): work beyond it needs an out-of-radius approval. */
  readonly branchRadiusMeters = computed(() => (this.branch()?.branchOperatingRadiusInKm ?? 0) * 1000); // km → metres
  readonly branchRadiusOptions: google.maps.CircleOptions = {
    strokeColor: '#0F172A',
    strokeOpacity: 0.55,
    strokeWeight: 1.5,
    fillColor: '#0F172A',
    fillOpacity: 0.03,
    clickable: false,
  };

  /**
   * What the map draws. B5b pins (plus every ticked place, so a selection stays visible) are grouped here when they
   * would overlap; B5b clusters (a large area) are drawn as they come, with the ticked places on top.
   */
  private readonly layout = computed(() => {
    const data = this.mapData();
    const z = this.viewport()?.zoom ?? 13;
    const byId = new Map<string, Located>();
    (data?.points ?? []).filter(isLocated).forEach((p) => byId.set(p.id, p));
    this.selectedLocated().forEach((p) => {
      if (!byId.has(p.id)) byId.set(p.id, p);
    });
    const all = [...byId.values()];
    if (data?.mode === 'Clusters') {
      const sel = this.selectedIds();
      return { singles: all.filter((p) => sel.has(p.id)), groups: [] as Located[][], server: data.clusters };
    }
    return { ...groupOverlapping(all, z), server: [] as GeoTagPointCluster[] };
  });

  /** Pins: single places (not grouped). */
  readonly markers = computed(() => {
    const sel = this.selectedIds();
    const seq = this.tripSeq();
    return this.layout().singles.map((p) => {
      const style = this.kindStyle(p.kind);
      const why = this.blockedReason(p);
      const on = sel.has(p.id);
      const dpd = 'dpd' in p ? p.dpd : null;
      const color = dpd != null ? dpdRangeOf(dpd).color : style.color;
      const n = seq.get(p.id);
      const content = why
        ? this.pins.iconPin(p.id, style.icon, PIN_BLOCKED, { small: true })
        : on
          ? this.pins.iconPin(p.id, style.icon, color, { selected: true, label: n ? String(n) : null })
          : this.pins.iconPin(p.id, style.icon, color, { small: true, outline: true });
      const co = 'creditOfficerName' in p && p.creditOfficerName ? ` · CO: ${p.creditOfficerName}` : '';
      const extra = (dpd != null ? ` · ${dpd} DPD · ₹${this.money('overdueAmount' in p ? p.overdueAmount : null)}` : '') + co;
      const warn = this.warnText(p);
      const state =
        (why ? ` · ${why}` : on ? `${n ? ` · stop ${n}` : ''} · selected (click to remove)` : ' · click to select') +
        (!why && warn ? ` · ⚠ ${warn}` : '') +
        (this.isUnverified(p) ? ` · ${LOCATION_NOT_VERIFIED.toLowerCase()}` : '');
      return { id: p.id, place: p, position: p.location, title: `${style.becomes}: ${p.name} · ${p.refCode}${extra}${state}`, content, z: on ? 300 : why ? 50 : 100 };
    });
  });

  /** Group badges: server clusters, or overlapping pins grouped here (ring = selected share of their available places). */
  readonly clusterMarkers = computed(() => {
    const { groups, server } = this.layout();
    const sel = this.selectedIds();
    const fromServer = server.map((c) => {
      const kinds = PICKER_KINDS.filter((k) => c.countByKind[k])
        .map((k) => `${c.countByKind[k]} ${KIND_STYLE[k].label.toLowerCase()}`)
        .join(', ');
      return { key: `s:${c.key}`, position: c.position, count: c.count, share: 0, members: null, bounds: c.bounds, title: `${c.count} places (${kinds}) · ${c.selectableCount} available · click to zoom in` } satisfies MapGroup & { share: number };
    });
    const local = groups.map((members) => {
      const open = members.filter((p) => !this.blockedReason(p) || sel.has(p.id));
      const chosen = open.filter((p) => sel.has(p.id)).length;
      const dpds = members.map((p) => ('dpd' in p ? p.dpd : null)).filter((d): d is number => d != null);
      const worst = dpds.length ? Math.max(...dpds) : null;
      return {
        key: `g:${members[0].id}:${members.length}`,
        position: members[0].location, // on the seed pin: seeds are at least `radius` apart, so badges and pins never overlap
        count: members.length,
        share: open.length ? chosen / open.length : 0,
        members,
        bounds: boundsOf(members.map((p) => p.location)),
        title: `${members.length} places · ${chosen} selected${worst != null ? ` · OD up to ${worst} DPD` : ''} · click to zoom in`,
      } satisfies MapGroup & { share: number };
    });
    return [...fromServer, ...local].map((g) => ({ ...g, content: this.clusterEl(g.key, g.count, g.share, PIN_FREE, '#16C784'), cluster: g }));
  });

  /** Not-yet-ticked available places in the exact view: known when B5b sent pins; null when it sent clusters. */
  readonly inViewCount = computed(() => {
    const data = this.mapData();
    const b = this.viewBounds();
    if (!data || !b || data.mode !== 'Points') return null;
    const sel = this.selectedIds();
    return data.points.filter((p) => isLocated(p) && inBounds(p.location, b) && !sel.has(p.id) && !this.blockedReason(p)).length;
  });

  readonly assigneeMarkers = computed(() =>
    this.showAssignee()
      ? this.assigneeTasks()
          // A task at a place that is not geo-tagged has no pin.
          .filter((t): t is JobTaskPoint & { targetLocation: GeoPoint } => !!t.targetLocation)
          .map((t) => ({
            id: t.taskId,
            position: t.targetLocation,
            title: `${this.assigneeName() ?? 'Assignee'}: ${t.taskNo} · ${t.taskTitle} · ${t.jobCode} (due ${t.jobEndDate})`,
            content: this.pins.dot(`a:${t.taskId}`, TASK_TYPE[t.taskType].color, 12),
          }))
      : [],
  );
  readonly homeMarker = computed(() => {
    const home = this.assigneeHome();
    if (!home || !this.showAssignee()) return null;
    return { position: home, content: this.pins.badge('__home', initials(this.assigneeName()), HOME_COLOR), title: `${this.assigneeName() ?? 'Assignee'}'s home` };
  });

  private contextKey = '';
  private branchKey = '';

  constructor() {
    this.maps.load().catch(() => undefined);

    // A new branch: start from clean filters.
    effect(() => {
      const id = this.branch()?.id ?? '';
      untracked(() => {
        if (id !== this.branchKey && this.branchKey) {
          this.creditOfficerId.set(null);
          this.dpdRange.set(null);
          this.tagging.set('All');
          this.searchText.set('');
          this.searchQuery.set('');
          this.summary.set(null);
        }
        this.branchKey = id;
      });
    });

    // Another branch, assignee, dates or job changes what is available: start the selection again.
    effect(() => {
      const key = [this.branch()?.id, this.assigneeId(), this.window()?.join('~'), this.jobId()].join('|');
      untracked(() => {
        if (this.contextKey && key !== this.contextKey && this.selected().length) {
          this.selected.set([]);
          this.flash('Selection cleared: availability changed.');
        }
        this.contextKey = key;
      });
    });

    // The list (and the counts) follow the filters.
    effect(() => {
      const f = this.filterBody();
      untracked(() => this.reloadList(f));
    });

    // The map follows the filters and the visible area, once it stops moving.
    effect(() => {
      const f = this.filterBody();
      const vp = this.viewport();
      const open = this.view() === 'map';
      untracked(() => {
        clearTimeout(this.mapTimer);
        if (!open || !f || !vp) return;
        if (!f.kinds.length) {
          this.mapSub?.unsubscribe();
          this.mapData.set(null);
          return;
        }
        this.mapTimer = setTimeout(() => this.loadMap(f, vp), MAP_DEBOUNCE_MS);
      });
    });

    // Frame the branch area whenever the map opens or the branch changes.
    effect(() => {
      const map = this.gmap();
      this.branch();
      if (map) untracked(() => this.fit(map));
    });
  }

  ngOnDestroy() {
    clearTimeout(this.noteTimer);
    clearTimeout(this.searchTimer);
    clearTimeout(this.mapTimer);
    this.listSub?.unsubscribe();
    this.mapSub?.unsubscribe();
    this.overlay?.setMap(null);
  }

  // ---------- Loading ----------

  private reloadList(f: GeoTagPointFilter | null) {
    this.listSub?.unsubscribe();
    this.listError.set(null);
    this.pageIndex = 0;
    if (!f || !f.kinds.length) {
      this.items.set([]);
      this.total.set(0);
      this.listLoading.set(false);
      return;
    }
    this.loadPage(f, 0, true);
  }

  private loadPage(f: GeoTagPointFilter, pageIndex: number, includeSummary: boolean) {
    this.listLoading.set(true);
    this.listSub = this.api
      .search({ ...f, pageIndex, pageSize: PAGE_SIZE, sortOn: 'default', sortDirection: 'asc', includeSummary })
      .subscribe({
        next: (r) => {
          this.pageIndex = pageIndex;
          this.items.set(pageIndex === 0 ? r.items : [...this.items(), ...r.items]);
          this.total.set(r.totalRecords);
          if (includeSummary && r.summary) this.summary.set(r.summary);
          this.listLoading.set(false);
        },
        error: () => {
          this.listLoading.set(false);
          this.listError.set('Places could not be loaded. Try again.');
        },
      });
  }

  loadMore() {
    const f = this.filterBody();
    if (!f || this.listLoading() || !this.hasMore()) return;
    this.loadPage(f, this.pageIndex + 1, false);
  }

  retryList() {
    this.reloadList(this.filterBody());
  }

  onListScroll(e: Event) {
    const el = e.target as HTMLElement;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 120) this.loadMore();
  }

  private loadMap(f: GeoTagPointFilter, vp: { bounds: GeoBounds; zoom: number }) {
    this.mapSub?.unsubscribe();
    this.mapLoading.set(true);
    this.mapError.set(null);
    this.mapSub = this.api.map({ ...f, tagging: 'Tagged', bounds: vp.bounds, zoom: vp.zoom, maxPoints: MAP_MAX_POINTS }).subscribe({
      next: (r) => {
        this.clusterCache.clear();
        this.mapData.set(r);
        this.mapLoading.set(false);
      },
      error: () => {
        this.mapLoading.set(false);
        this.mapError.set('Map places could not be loaded.');
      },
    });
  }

  // ---------- Filters ----------

  setView(view: PlacePickerView) {
    this.view.set(view);
    // "Not geo-tagged only" is a list filter: those places are never on the map.
    if (view === 'map' && this.tagging() === 'Untagged') this.tagging.set('All');
    if (view === 'list') {
      this.cancelDraw();
      this.cancelDraft();
      this.fieldHint.set(false);
      this.overlay?.setMap(null);
      this.overlay = null;
      this.gmap.set(null);
      this.viewBounds.set(null);
      this.viewport.set(null);
      this.viewportKey = '';
      this.mapSub?.unsubscribe();
      this.mapData.set(null);
    }
    try {
      localStorage.setItem(VIEW_KEY, view);
    } catch {
      /* storage blocked: keep the choice for this session only */
    }
  }

  onSearchInput(value: string) {
    this.searchText.set(value);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      const q = value.trim();
      this.searchQuery.set(q.length >= 2 ? q : '');
    }, SEARCH_DEBOUNCE_MS);
  }

  /** List: show only the places that are not geo-tagged, or everything again. */
  toggleUntaggedOnly() {
    this.tagging.update((t) => (t === 'Untagged' ? 'All' : 'Untagged'));
  }

  toggleKind(kind: PickerKind) {
    this.hiddenKinds.update((set) => {
      const next = new Set(set);
      if (next.has(kind)) next.delete(kind);
      else next.add(kind);
      return next;
    });
  }

  kindStyle(kind: GeoTagKind): KindStyle {
    return KIND_STYLE[kind as PickerKind] ?? KIND_STYLE.GroupCentre;
  }

  dpdColor(dpd: number) {
    return dpdRangeOf(dpd).color;
  }

  money(n: number | null | undefined) {
    return (n ?? 0).toLocaleString('en-IN');
  }

  // ---------- Availability ----------

  /** Already in the task list being built (the server cannot know that yet). */
  private takenInList(p: AnyPlace): boolean {
    const keys = this.takenKeys();
    if (!keys.size || !needsKey(p.kind)) return false;
    return keys.has(targetKey(defaultTypeFor(p.kind as PickerKind), { kind: p.kind, originRefId: p.refId, targetLocation: p.location } as TaskTarget));
  }

  /** Why the place cannot be ticked, or null. A missing or unverified location never blocks (Dec 2026). */
  blockedReason(p: AnyPlace): string | null {
    if (this.takenInList(p)) return 'already in this list';
    return p.availability?.state === 'Blocked' ? availabilityText(p.availability) : null;
  }

  /** "Also pending with …": can still be ticked. */
  warnText(p: AnyPlace): string | null {
    return p.availability?.state === 'Warned' ? availabilityText(p.availability) : null;
  }

  /** A group, member or OD member with a location that is not verified yet: badge only, still selectable. */
  isUnverified(p: AnyPlace): boolean {
    return !!p.location && needsVerifiedLocation(p.kind) && 'verified' in p && p.verified === false;
  }

  /** Not geo-tagged: selectable from the list, becomes a task with no location; never on the map. */
  isUntagged(p: AnyPlace): boolean {
    return !p.location;
  }

  // ---------- Selection ----------

  isSelected(id: string) {
    return this.selectedIds().has(id);
  }

  toggle(p: AnyPlace) {
    if (this.isSelected(p.id)) {
      this.selected.update((list) => list.filter((x) => x.id !== p.id));
      return;
    }
    if (this.blockedReason(p)) return;
    this.selected.update((list) => [...list, toSelectable(p)]);
  }

  /** Pin click on the map (also stops the same click from dropping a field point). */
  onPinClick(p: AnyPlace | null) {
    this.markerClickedAt = Date.now();
    if (p) this.toggle(p);
  }

  /** Adds the selectable, not yet ticked places; returns how many were added. */
  private addPlaces(list: SelectablePlace[]): number {
    const have = this.selectedIds();
    const fresh = list.filter((p) => !have.has(p.id) && !this.blockedReason(p));
    if (fresh.length) this.selected.update((cur) => [...cur, ...fresh]);
    return fresh.length;
  }

  private removeIds(ids: string[]) {
    if (!ids.length) return;
    const drop = new Set(ids);
    this.selected.update((list) => list.filter((x) => !drop.has(x.id)));
  }

  clear() {
    this.selected.set([]);
  }

  /** B5c with the current filters and an optional area; adds what comes back. */
  private selectFromServer(area: { bounds?: GeoBounds; polygon?: GeoPoint[] }, what: string) {
    const f = this.filterBody();
    if (!f || !f.kinds.length || this.selecting()) return;
    this.selecting.set(true);
    // An area (in view / drawn) can only hold geo-tagged places; "Select all" keeps the list's own filter.
    const tagging = area.bounds || area.polygon ? 'Tagged' : f.tagging;
    // `All`, not `Selectable`: the backend still marks unverified / untagged places Blocked (3 Dec 2026), which the
    // service turns back into Available; `addPlaces` drops what is really blocked. Back to `Selectable` once fixed.
    const noArea = !area.bounds && !area.polygon;
    this.api
      .select({ ...f, tagging, availability: 'All', ...area, limit: SELECT_LIMIT })
      .pipe(
        // The backend's B5c leaves out places that are not geo-tagged (3 Dec 2026). When "Select all" comes back empty
        // but the list has selectable places, collect them from the list (B5a) instead. Not needed once B5c is fixed.
        switchMap((r) => (noArea && !r.items.length && this.selectableTotal() > 0 ? this.selectViaList(f) : of(r))),
      )
      .subscribe({
        next: (r) => {
          this.selecting.set(false);
          const added = this.addPlaces(r.items);
          const skipped = r.items.length - added;
          let text = `${added} added ${what}`;
          if (skipped) text += ` · ${skipped} skipped (already selected, in the list or unavailable)`;
          if (r.truncated) text += ` · only the first ${SELECT_LIMIT.toLocaleString('en-IN')} of ${r.total.toLocaleString('en-IN')}: narrow the filters for the rest`;
          this.flash(`${text}.`, r.truncated ? 8000 : 4000);
        },
        error: () => {
          this.selecting.set(false);
          this.flash('The places could not be selected. Try again.');
        },
      });
  }

  /** Every place matching the filters, read from the list API 100 at a time (up to SELECT_LIMIT), in the B5c shape. */
  private selectViaList(f: GeoTagPointFilter): Observable<GeoTagPointSelectResponse> {
    const page = (pageIndex: number) =>
      this.api.search({ ...f, pageIndex, pageSize: 100, sortOn: 'default', sortDirection: 'asc', includeSummary: false }).pipe(map((r) => ({ r, pageIndex })));
    return page(0).pipe(
      expand(({ r, pageIndex }) => ((pageIndex + 1) * 100 < Math.min(r.totalRecords, SELECT_LIMIT) ? page(pageIndex + 1) : EMPTY)),
      reduce<{ r: GeoTagPointSearchResponse }, GeoTagPointSelectResponse>(
        (acc, { r }) => ({ items: [...acc.items, ...r.items.map(toSelectable)], total: r.totalRecords, truncated: r.totalRecords > SELECT_LIMIT }),
        { items: [], total: 0, truncated: false },
      ),
    );
  }

  /** List: every available place matching the filters and search (not just the loaded rows). */
  selectAllMatching() {
    this.selectFromServer({}, 'from the filtered list');
  }

  /** Map: every available place in the visible area, inside clusters too. */
  selectInView() {
    const b = this.viewBounds();
    if (b) this.selectFromServer({ bounds: b }, 'from the map view');
  }

  // ---------- Map events ----------

  onMapInitialized(map: google.maps.Map) {
    // An empty overlay gives access to the map projection (screen pixel ↔ lat/lng) for area drawing.
    const ov = new google.maps.OverlayView();
    ov.onAdd = () => undefined;
    ov.draw = () => undefined;
    ov.onRemove = () => undefined;
    ov.setMap(map);
    this.overlay = ov;
    this.gmap.set(map);
  }

  onMapIdle() {
    const map = this.gmap();
    const b = map?.getBounds();
    if (!map || !b) return;
    // Vector maps zoom in fractions after fitBounds; B5b takes a whole zoom (0–22).
    const zoom = Math.min(22, Math.max(0, Math.round(map.getZoom() ?? 13)));
    const exact = toGeoBounds(b);
    const padded = toGeoBounds(b, 0.2);
    const key = `${zoom}|${exact.south.toFixed(4)},${exact.west.toFixed(4)},${exact.north.toFixed(4)},${exact.east.toFixed(4)}`;
    if (key === this.viewportKey) return;
    this.viewportKey = key;
    this.viewBounds.set(exact);
    this.viewport.set({ bounds: padded, zoom });
  }

  onMapClick(e: google.maps.MapMouseEvent) {
    const at = e.latLng ? { lat: +e.latLng.lat().toFixed(6), lng: +e.latLng.lng().toFixed(6) } : null;
    if (!at || this.drawMode()) return;
    // Let a marker click on the same tap win (the two events can arrive in either order).
    setTimeout(() => {
      if (Date.now() - this.markerClickedAt < 400) return;
      this.openDraft(at);
    });
  }

  zoomInto(c: MapGroup) {
    this.markerClickedAt = Date.now();
    const map = this.gmap();
    if (!map) return;
    const b = c.bounds;
    if (b.south === b.north && b.west === b.east) {
      map.setCenter(c.position);
      map.setZoom((map.getZoom() ?? 13) + 2);
    } else map.fitBounds(new google.maps.LatLngBounds({ lat: b.south, lng: b.west }, { lat: b.north, lng: b.east }), 60);
  }

  refit() {
    const map = this.gmap();
    if (map) this.fit(map);
  }

  // ---------- Field point ----------

  /** "Field point" button: switch to the map and explain. */
  startFieldPoint() {
    if (this.view() !== 'map') this.setView('map');
    this.fieldHint.set(true);
  }

  private openDraft(at: GeoPoint) {
    this.fieldHint.set(false);
    if (!this.draft()) {
      this.draftName.set('');
      this.draftNotes.set('');
      this.radiusTouched = false;
      this.draftRadius.set(FIELD_RADIUS[this.draftType()]);
    }
    this.draftError.set(null);
    this.draft.set(at);
  }

  setDraftType(type: FieldPointType) {
    this.draftType.set(type);
    if (!this.radiusTouched) this.draftRadius.set(FIELD_RADIUS[type]);
  }

  setDraftRadius(value: string) {
    this.radiusTouched = true;
    this.draftRadius.set(Math.max(10, Math.round(+value || 0)));
  }

  onDraftDrag(e: google.maps.MapMouseEvent) {
    if (e.latLng) this.draft.set({ lat: +e.latLng.lat().toFixed(6), lng: +e.latLng.lng().toFixed(6) });
  }

  cancelDraft() {
    this.draft.set(null);
    this.draftError.set(null);
  }

  confirmDraft() {
    const at = this.draft();
    const name = this.draftName().trim();
    if (!at) return;
    if (name.length < 3) {
      this.draftError.set('Give the place a name, e.g. "Jateswar market".');
      return;
    }
    this.addFieldPoint.emit({ type: this.draftType(), name, location: at, radiusMeters: this.draftRadius(), notes: this.draftNotes().trim() || null });
    this.flash(`${TASK_TYPE[this.draftType()].label} at ${name} added to the list.`);
    this.cancelDraft();
  }

  // ---------- Trip estimate ----------

  async estimateTrip() {
    const origin = this.branch()?.location;
    // Places that are not geo-tagged cannot be routed: the estimate covers the geo-tagged ones only.
    const places = this.selectedLocated();
    if (!origin || !places.length) return;
    this.tripLoading.set(true);
    this.tripError.set(null);
    try {
      const route = await this.routing.plan(origin, places.map((p) => p.location), { destination: origin, optimize: true });
      this.trip.set({ ids: places.map((p) => p.id), route });
    } catch (err) {
      this.trip.set(null);
      this.tripError.set(err instanceof Error ? err.message : 'Route could not be calculated.');
    } finally {
      this.tripLoading.set(false);
    }
  }

  clearTrip() {
    this.trip.set(null);
    this.tripError.set(null);
  }

  // ---------- Area drawing ----------

  startDraw(mode: DrawMode) {
    if (!this.gmap()) return;
    this.cancelDraft();
    this.fieldHint.set(false);
    this.drawMode.set(mode);
    this.drawPath.set([]);
    this.note.set(null);
  }

  cancelDraw() {
    this.drawing = false;
    this.drawMode.set(null);
    this.drawPath.set([]);
  }

  onPointerDown(e: PointerEvent) {
    if (e.button !== 0) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    this.drawing = true;
    this.drawPath.set([this.px(e)]);
    e.preventDefault();
  }

  onPointerMove(e: PointerEvent) {
    if (!this.drawing) return;
    const p = this.px(e);
    const path = this.drawPath();
    const last = path[path.length - 1];
    if (!last || Math.hypot(p.x - last.x, p.y - last.y) >= 4) this.drawPath.set([...path, p]);
  }

  onPointerUp() {
    if (!this.drawing) return;
    this.drawing = false;
    const path = this.drawPath();
    const mode = this.drawMode();
    const proj = this.overlay?.getProjection();
    this.cancelDraw();
    if (!mode || !proj || path.length < 3) return;

    if (mode === 'remove') {
      // The ticked places are all known here: test them on screen, no server call.
      const ids = this.selectedLocated()
        .filter((p) => {
          const pt = proj.fromLatLngToContainerPixel(new google.maps.LatLng(p.location.lat, p.location.lng));
          return !!pt && insidePolygon(pt.x, pt.y, path);
        })
        .map((p) => p.id);
      this.removeIds(ids);
      this.flash(`${ids.length} removed from the selection.`);
      return;
    }
    // Add: the shape goes to B5c (at most 200 points), so places inside clusters are found too.
    const step = Math.ceil(path.length / POLYGON_MAX);
    const polygon = path
      .filter((_, i) => i % step === 0)
      .map((p) => proj.fromContainerPixelToLatLng(new google.maps.Point(p.x, p.y)))
      .filter((ll): ll is google.maps.LatLng => !!ll)
      .map((ll) => ({ lat: round6(ll.lat()), lng: round6(ll.lng()) }));
    if (polygon.length >= 3) this.selectFromServer({ polygon }, 'from the area');
  }

  private px(e: PointerEvent): Px {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  // ---------- Helpers ----------

  flash(text: string, ms = 4000) {
    clearTimeout(this.noteTimer);
    this.note.set(text);
    this.noteTimer = setTimeout(() => this.note.set(null), ms);
  }

  /** Round cluster badge; the coloured share of the ring is the selected share of its available places. */
  private clusterEl(key: string, count: number, selectedShare: number, base: string, selected: string): HTMLElement {
    let el = this.clusterCache.get(key);
    if (!el) {
      el = document.createElement('div');
      el.className = 'trk-marker-cluster';
      el.appendChild(document.createElement('span'));
      this.clusterCache.set(key, el);
    }
    const size = count < 10 ? 34 : count < 50 ? 40 : count < 200 ? 46 : 54;
    el.style.width = `${size}px`;
    el.style.height = `${size}px`;
    el.style.setProperty('--trk-color', base);
    el.style.setProperty('--trk-sel', selected);
    el.style.setProperty('--sel', selectedShare.toFixed(3));
    (el.firstChild as HTMLElement).textContent = String(count);
    return el;
  }

  /** Frames the branch's operating area (or the branch itself when it has no radius). */
  private fit(map: google.maps.Map) {
    const b = this.branch()?.location;
    if (!b) return;
    const r = this.branchRadiusMeters();
    const circle = r ? new google.maps.Circle({ center: b, radius: r }).getBounds() : null;
    if (circle) map.fitBounds(circle, 0);
    else {
      map.setCenter(b);
      map.setZoom(13);
    }
  }
}

/** Kinds whose task is keyed by the place (all picker kinds). */
function needsKey(kind: GeoTagKind): boolean {
  return (PICKER_KINDS as readonly string[]).includes(kind);
}
