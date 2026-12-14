import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, DestroyRef, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { GoogleMap, MapAdvancedMarker, MapCircle, MapInfoWindow, MapPolyline } from '@angular/google-maps';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { EmployeeRoute, LivePosition, LiveStatus } from '../../models/live-position';
import { MapsLoaderService } from '../../services/maps-loader.service';
import { LiveTrackingStore } from '../../stores/live-tracking-store';
import { TrackingLookupStore } from '../../stores/tracking-lookup-store';
import { TrackingSettingsStore } from '../../stores/tracking-settings-store';
import { DEFAULT_CENTER, centroid, distanceMeters, formatDistance, toDateKey } from '../../utils/geo-utils';
import { MarkerContentCache, initials } from '../../utils/marker-content';
import { TRACKING_POLL_MS, pollWhileVisible } from '../../utils/poll';
import { LIVE_STATUS, roleLabel, STOP_KIND } from '../../utils/tracking-labels';
import { MapStatus } from '../../components/shared/map-status/map-status';
import { TrackingChip } from '../../components/shared/tracking-chip/tracking-chip';
import { TrkDateField } from '../../components/shared/date-field/trk-date-field';
import { LiveBadge } from '../../components/shared/live-badge/live-badge';
import { MotionSegment } from '../../utils/live-message';
import { GeoPoint } from '../../models/geo';
import {
  LucideBuilding2,
  LucideBuildingComplex,
  LucideClipboardCheck,
  LucideIconData,
  LucideNavigation,
  LucideSatellite,
  LucideTimer,
} from '@lucide/angular';
import { groupByScreenDistance } from '../../utils/screen-grouping';
import { RoadCheckService, RoadCheckState } from '../../services/road-check.service';
import { ROAD_CHECK_LINE, odometerBelowRoads } from '../../utils/road-check';

type StatusFilter = LiveStatus | 'All';

/** What the hover card on the map shows: a branch, a person or a group of people, by id / key (the card reads the latest data). */
type MapTip = { kind: 'branch' | 'person' | 'group'; id: string };

/** Status icon in the corner of each person badge (same icons as the status chips). */
const STATUS_ICON: Record<LiveStatus, LucideIconData> = {
  OnTask: LucideClipboardCheck.icon,
  AtBranch: LucideBuilding2.icon,
  Moving: LucideNavigation.icon,
  Idle: LucideTimer.icon,
  Offline: LucideSatellite.icon,
};

/**
 * Badge colour per status. The chips' green and amber are too light behind white 9 px initials (3.3:1 and 3.2:1);
 * the 700 shades pass WCAG AA (4.5:1). The others already do.
 */
const BADGE_COLOR: Record<LiveStatus, string> = {
  ...(Object.fromEntries(Object.entries(LIVE_STATUS).map(([k, t]) => [k, t.color])) as Record<LiveStatus, string>),
  OnTask: '#15803D',
  Idle: '#B45309',
};

/** People closer than this on screen are drawn as one group badge... */
const GROUP_RADIUS_PX = 30;
/** ...below this zoom; from here on (street level) everyone is drawn on their own. */
const GROUP_UNTIL_ZOOM = 15;
/** Fitting the map to a selected person never zooms in closer than this. */
const FIT_MAX_ZOOM = 16;

/** Colour of branch markers and their radius circles. */
const BRANCH_COLOR = '#0F172A';
/** Used when a branch has no operating radius (the contract default). */
const DEFAULT_BRANCH_RADIUS_KM = 30;

/** A marker glides to a new position over this long instead of jumping. */
const GLIDE_MS = 1500;
/** Farther than this (a GPS gap, a first fix far away) the marker jumps: gliding would draw a path nobody travelled. */
const GLIDE_MAX_METERS = 5000;

/** Arrow drawn along a path, pointing the way it was travelled (SVG path, so no `google` namespace is needed before the map loads). */
const DIRECTION_ARROW = (color: string): google.maps.IconSequence => ({
  icon: { path: 'M 0,-2 L 1.6,1.6 L 0,0.7 L -1.6,1.6 Z', scale: 3, fillColor: '#FFFFFF', fillOpacity: 1, strokeColor: color, strokeWeight: 1.2 },
  offset: '40px',
  repeat: '90px',
});

interface Glide {
  from: GeoPoint;
  to: GeoPoint;
  start: number;
}

const samePoint = (a: GeoPoint, b: GeoPoint) => a.lat === b.lat && a.lng === b.lng;

/** Icon of a plotted motion period. */
const MOTION_ICON: Partial<Record<LiveStatus, LucideIconData>> = {
  Idle: LucideTimer.icon,
  OnTask: LucideClipboardCheck.icon,
  Offline: LucideSatellite.icon,
};

@Component({
  selector: 'qfin-live-map',
  imports: [
    DatePipe,
    DecimalPipe,
    RouterLink,
    MatTooltipModule,
    LucideDynamicIcon,
    GoogleMap,
    MapAdvancedMarker,
    MapCircle,
    MapInfoWindow,
    MapPolyline,
    MapStatus,
    TrackingChip,
    TrkDateField,
    LiveBadge,
  ],
  templateUrl: './live-map.html',
  host: { '(document:keydown.escape)': 'onEscape($event)' },
})
export class LiveMap {
  readonly store = inject(LiveTrackingStore);
  readonly lookup = inject(TrackingLookupStore);
  readonly maps = inject(MapsLoaderService);
  private readonly settingsStore = inject(TrackingSettingsStore);
  private readonly roadChecks = inject(RoadCheckService);
  private readonly destroyRef = inject(DestroyRef);

  readonly LIVE_STATUS = LIVE_STATUS;
  readonly roleLabel = roleLabel;
  readonly formatDistance = formatDistance;
  readonly initials = initials;
  readonly pollSeconds = TRACKING_POLL_MS / 1000;
  private readonly markers = new MarkerContentCache();

  readonly statusFilter = signal<StatusFilter>('All');
  readonly search = signal('');
  readonly selectedId = signal<string | null>(null);
  /**
   * Branch radius circles: automatic (null) = shown only for a filtered branch or the selected person's branch, where they
   * help; 33 overlapping circles in the all-branches view only add clutter. The checkbox sets it on or off for good.
   */
  readonly radiusChoice = signal<boolean | null>(null);
  readonly showBranchRadius = computed(() => this.radiusChoice() ?? (this.focused() || !!this.store.branchId()));
  readonly showRoute = signal(false);
  readonly lastUpdated = signal<Date>(new Date());
  readonly now = signal(Date.now());

  readonly homeRadius = computed(() => this.settingsStore.settings()?.homeRadiusMeters ?? 50);

  readonly statusChips = computed(() => {
    const counts = this.store.countsByStatus();
    const total = this.store.positions().length;
    return [
      { key: 'All' as StatusFilter, label: 'All', count: total, color: '#334155' },
      ...(Object.keys(LIVE_STATUS) as LiveStatus[]).map((k) => ({ key: k as StatusFilter, label: LIVE_STATUS[k].label, count: counts[k], color: LIVE_STATUS[k].color })),
    ];
  });

  readonly people = computed(() => {
    const text = this.search().trim().toLowerCase();
    const f = this.statusFilter();
    return this.store
      .positions()
      .filter((p) => (f === 'All' || p.status === f) && (!text || p.employeeName.toLowerCase().includes(text)))
      // Open alerts first, then by name. Not by "has a position": clicking someone loads their trail, which gives them a
      // position and made the clicked row jump to the top of the list.
      .sort((a, b) => b.openAlertCount - a.openAlertCount || a.employeeName.localeCompare(b.employeeName));
  });

  readonly selected = computed(() => this.store.positions().find((p) => p.employeeId === this.selectedId()) ?? null);
  readonly selectedOfficer = computed(() => (this.selectedId() ? this.lookup.officerById().get(this.selectedId()!) : undefined));

  /** The map follows the selected person's new positions; dragging the map stops it, the Follow button resumes it. */
  readonly follow = signal(true);
  private readonly map = viewChild(GoogleMap);

  /** Marker positions as drawn: each glides to its person's new position (see `glideTo`). */
  readonly shownPositions = signal<ReadonlyMap<string, GeoPoint>>(new Map());
  private readonly glides = new Map<string, Glide>();
  private frame: number | null = null;

  // --- Map layers ---------------------------------------------------------------------------
  readonly center = signal(DEFAULT_CENTER);
  readonly zoom = signal(9);
  /** The map's actual zoom (also after the user zooms), for grouping people. */
  readonly mapZoom = signal(9);

  /**
   * Focus mode: once someone is selected the map shows only their data (their marker, trail, motion points, home and
   * posting branch with its radius); everyone and everything else is hidden until the selection is cleared.
   */
  readonly focused = computed(() => !!this.selected());

  /** People on the map (only the selected one in focus mode) at their drawn (gliding) position. */
  private readonly mappedPeople = computed(() => {
    const sel = this.selected();
    const shown = this.shownPositions();
    return (sel ? [sel] : this.people())
      .filter((p) => !!p.location)
      .map((p) => ({ person: p, at: shown.get(p.employeeId) ?? p.location! }));
  });

  /** People drawn on their own, and people close together on screen drawn as one group badge (zoomed out only). */
  private readonly personLayout = computed(() => {
    const all = this.mappedPeople();
    const z = this.mapZoom();
    if (this.focused() || z >= GROUP_UNTIL_ZOOM) return { singles: all, groups: [] as (typeof all)[] };
    return groupByScreenDistance(all, (m) => m.at, z, GROUP_RADIUS_PX);
  });

  readonly personMarkers = computed(() =>
    this.personLayout().singles.map(({ person: p, at }) => {
      const o = this.lookup.officerById().get(p.employeeId);
      return {
        id: p.employeeId,
        position: at,
        content: this.markers.badge(`p-${p.employeeId}`, initials(p.employeeName), BADGE_COLOR[p.status], {
          selected: p.employeeId === this.selectedId(),
          pulse: p.openAlertCount > 0,
          compact: true,
          statusIcon: STATUS_ICON[p.status],
          ariaLabel: [p.employeeName, o?.employeeCode, o?.designation || roleLabel(p.role), LIVE_STATUS[p.status].label].filter(Boolean).join(', '),
        }),
        zIndex: p.employeeId === this.selectedId() ? 1000 : p.openAlertCount ? 500 : 100,
      };
    }),
  );

  /** Group badges: count in the middle, the green share of the ring = people not offline. Click zooms in to them. */
  readonly groupMarkers = computed(() =>
    this.personLayout().groups.map((members) => {
      const people = members.map((m) => m.person);
      const active = people.filter((p) => p.status !== 'Offline').length;
      const alerts = people.filter((p) => p.openAlertCount > 0).length;
      const key = `g-${people[0].employeeId}`;
      return {
        key,
        position: members[0].at, // on the seed person: seeds are at least GROUP_RADIUS_PX apart, so badges never overlap
        people,
        content: this.markers.group(key, people.length, '#94A3B8', '#16A34A', active / people.length, {
          alert: alerts > 0,
          ariaLabel: `${people.length} people, ${active} active${alerts ? `, ${alerts} with open alerts` : ''}. Zoom in to see them.`,
        }),
        zIndex: alerts ? 600 : 150,
      };
    }),
  );

  /** Posting branch of the selected person (the only branch drawn in focus mode). */
  readonly focusBranchId = computed(() => {
    const p = this.selected();
    return p ? (this.selectedOfficer()?.organizationUnitId ?? p.branchId) : null;
  });

  readonly branchMarkers = computed(() => {
    const focus = this.focused() ? this.focusBranchId() : null;
    const filter = this.store.branchId();
    return this.lookup
      .branches()
      .filter((b) => !!b.location && (this.focused() ? b.id === focus : !filter || b.id === filter))
      .map((b) => {
        const radiusKm = b.branchOperatingRadiusInKm || DEFAULT_BRANCH_RADIUS_KM;
        return {
          ...b,
          location: b.location!,
          radiusKm,
          // branchOperatingRadiusInKm is in km (checked on organization-units, 8 Dec 2026: 30 = 30 km); circles take metres.
          radiusMeters: radiusKm * 1000,
          content: this.markers.iconPin(`b-${b.id}`, LucideBuildingComplex.icon, BRANCH_COLOR, {
            outline: true,
            small: !this.focused() && !filter,
            ariaLabel: `${b.name}, code ${b.code}, ${b.areaName}, ${b.divisionName}, ${radiusKm} km operating radius`,
          }),
        };
      });
  });

  /** Legend text for the radius circles: the radius when every drawn branch has the same one. */
  readonly radiusLegend = computed(() => {
    const radii = [...new Set(this.branchMarkers().map((b) => b.radiusKm))];
    return radii.length === 1 ? `${radii[0]} km branch radius` : 'Branch operating radius';
  });

  /** Operating radius (km) of the selected person's posting branch, for the "From branch" warning. */
  readonly selectedBranchRadiusKm = computed(() => {
    const id = this.focusBranchId();
    return (id && this.lookup.branchById().get(id)?.branchOperatingRadiusInKm) || DEFAULT_BRANCH_RADIUS_KM;
  });

  // --- Hover card -----------------------------------------------------------------------------
  private readonly infoWindow = viewChild(MapInfoWindow);
  readonly tip = signal<MapTip | null>(null);
  readonly tipBranch = computed(() => {
    const t = this.tip();
    return t?.kind === 'branch' ? (this.lookup.branchById().get(t.id) ?? null) : null;
  });
  readonly tipPerson = computed(() => {
    const t = this.tip();
    if (t?.kind !== 'person') return null;
    const p = this.store.positions().find((x) => x.employeeId === t.id);
    return p ? { position: p, officer: this.lookup.officerById().get(t.id) } : null;
  });
  readonly tipGroup = computed(() => {
    const t = this.tip();
    if (t?.kind !== 'group') return null;
    const people = this.groupMarkers().find((g) => g.key === t.id)?.people ?? null;
    if (!people) return null;
    const counts = (Object.keys(LIVE_STATUS) as LiveStatus[])
      .map((k) => ({ status: k, count: people.filter((p) => p.status === k).length }))
      .filter((c) => c.count);
    return { people: people.slice(0, 6), more: Math.max(0, people.length - 6), total: people.length, counts };
  });
  readonly tipOptions: google.maps.InfoWindowOptions = { headerDisabled: true, disableAutoPan: true, maxWidth: 280 };

  readonly homeMarker = computed(() => {
    const o = this.selectedOfficer();
    return o?.presentLocation ? { position: o.presentLocation, content: this.markers.pin('home', '⌂', '#D97706', { small: true }) } : null;
  });

  // --- Today's trail of the selected person (GPS service history + live fixes) ----------------------------------
  /** Hidden while "Show route" is on (the day route has its own line). */
  readonly trailPath = computed(() => {
    if (this.showRoute()) return [];
    // Cleaned: low-accuracy fixes and impossible jumps are not drawn (they zigzag for kilometres around a standing person).
    const path = this.store.cleanTrail().fixes.map((f) => f.location);
    // While the marker glides to the newest fix, the line grows with it instead of reaching the fix first.
    const id = this.selectedId();
    const shown = id ? this.shownPositions().get(id) : undefined;
    const last = path.at(-1);
    if (shown && last && this.glides.has(id!) && samePoint(this.glides.get(id!)!.to, last)) path[path.length - 1] = shown;
    return path;
  });
  readonly trailStart = computed(() => {
    const first = this.trailPath()[0];
    return first ? { position: first, content: this.markers.dot('trail-start', '#16A34A', 10) } : null;
  });
  /** Today's STOPPED / ON_TASK / OFFLINE periods of the selected person (`GET /api/v1/motion` + `/motion` topic). */
  readonly motionMarkers = computed(() =>
    this.showRoute()
      ? []
      : this.store.motionPoints().map((m) => ({
          key: `${m.from}|${m.status}`,
          position: m.location,
          title: `${LIVE_STATUS[m.status].label} · ${this.time(m.from)} – ${m.to ? this.time(m.to) : 'now'} (${this.hm(this.motionMinutes(m))})`,
          content: this.markers.iconPin(`mo-${m.from}-${m.status}`, MOTION_ICON[m.status] ?? LucideTimer.icon, LIVE_STATUS[m.status].color, {
            small: true,
            selected: !m.to,
          }),
        })),
  );
  readonly trailLine: google.maps.PolylineOptions = {
    strokeColor: '#0EA5E9',
    strokeOpacity: 0.9,
    strokeWeight: 5,
    clickable: false,
    icons: [DIRECTION_ARROW('#0369A1')],
  };
  /** The selected person's view is fitted again once their trail has loaded. */
  private fitAfterTrail = false;
  /** Last position the map panned to while following (person + point). */
  private followedKey = '';

  // --- Road check of today (Routes API through the places the accurate GPS proves) --------------
  readonly roadState = signal<RoadCheckState | null>(null);
  readonly showRoadLine = signal(true);
  readonly roadCheckLine = ROAD_CHECK_LINE;
  /** The check of the selected person today, if one was run. */
  readonly roadCheck = computed(() => {
    const s = this.roadState();
    return s && s.key === `${this.selectedId()}|${toDateKey()}` ? s : null;
  });
  readonly roadLinePath = computed(() => {
    const s = this.roadCheck();
    return s?.state === 'done' && s.check && this.showRoadLine() && !this.showRoute() ? s.check.path : [];
  });
  readonly roadOdometerLow = computed(() => {
    const s = this.roadCheck();
    return s?.state === 'done' && odometerBelowRoads(s.odometerKm, s.check?.km);
  });

  async checkRoads() {
    const id = this.selectedId();
    if (!id || this.roadCheck()?.state === 'loading') return;
    const date = toDateKey();
    const key = `${id}|${date}`;
    this.showRoadLine.set(true);
    this.roadState.set({ key, state: 'loading' });
    const result = await this.roadChecks.run(id, date, this.store.trail());
    if (this.roadState()?.key === key) this.roadState.set(result);
  }

  // --- Route playback ------------------------------------------------------------------------
  readonly route = this.store.route;
  readonly playIndex = signal(0);
  readonly playing = signal(false);
  private timer: number | null = null;

  readonly routePath = computed(() => (this.showRoute() ? (this.route()?.points ?? []) : []));
  readonly playedPath = computed(() => this.routePath().slice(0, this.playIndex() + 1));
  readonly playHead = computed(() => {
    const pts = this.routePath();
    if (!pts.length) return null;
    const p = pts[Math.min(this.playIndex(), pts.length - 1)];
    return { point: p, content: this.markers.dot('head', '#0F172A', 16) };
  });
  readonly stopMarkers = computed(() =>
    this.showRoute()
      ? (this.route()?.stops ?? []).map((s, i) => ({
          key: `s${i}`,
          position: s.location,
          title: `${s.seq}. ${s.label ?? 'Undesignated stop'} · ${s.durationMinutes} min (${new Date(s.from).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })})`,
          content: this.markers.pin(`stop-${i}`, `${s.durationMinutes}′`, STOP_KIND[s.kind].color, { small: true }),
        }))
      : [],
  );

  readonly routeLine: google.maps.PolylineOptions = { strokeColor: '#94A3B8', strokeOpacity: 0.9, strokeWeight: 4, clickable: false };
  readonly playedLine: google.maps.PolylineOptions = {
    strokeColor: '#2563EB',
    strokeOpacity: 0.95,
    strokeWeight: 5,
    clickable: false,
    icons: [DIRECTION_ARROW('#1E40AF')],
  };
  readonly branchCircle: google.maps.CircleOptions = { strokeColor: BRANCH_COLOR, strokeOpacity: 0.35, strokeWeight: 1, fillColor: BRANCH_COLOR, fillOpacity: 0.03, clickable: false };
  readonly homeCircle: google.maps.CircleOptions = { strokeColor: '#D97706', strokeWeight: 1.5, fillColor: '#D97706', fillOpacity: 0.2, clickable: false };
  readonly mapOptions: google.maps.MapOptions = { streetViewControl: false, mapTypeControl: true, fullscreenControl: true, clickableIcons: false };

  constructor() {
    this.maps.load().catch(() => undefined);

    // Team roster (active-users) and the selected person's GPS / motion pushed as they happen; the 30 s poll below stays on.
    this.store.followLive();

    pollWhileVisible(() => {
      this.store.refreshPositions();
      // No live connection for the selected person (refused or down): refresh their trail and motion points by polling.
      if (this.store.trailEmployeeId() && !this.store.personLive()) this.store.reloadTrail();
      if (this.showRoute() && this.store.routeDate() === toDateKey()) this.store.refreshRoute();
    });

    // "x min ago" labels.
    const tick = window.setInterval(() => this.now.set(Date.now()), 30_000);
    this.destroyRef.onDestroy(() => {
      window.clearInterval(tick);
      if (this.frame !== null) cancelAnimationFrame(this.frame);
      this.stop();
      this.store.trailEmployeeId.set(null);
    });

    // Once the selected person's trail has loaded, fit the view to it as well (one time per selection).
    effect(() => {
      const trail = this.store.trail();
      const loading = this.store.trailLoading();
      if (!this.fitAfterTrail || loading) return;
      this.fitAfterTrail = false;
      if (trail.length) untracked(() => this.fitToSelection());
    });

    effect(() => {
      if (!this.store.loading()) this.lastUpdated.set(new Date());
    });

    // Markers glide to each new position (live fix, roster, poll) instead of jumping.
    effect(() => {
      const targets = new Map(this.store.positions().filter((p) => !!p.location).map((p) => [p.employeeId, p.location!] as const));
      untracked(() => this.glideTo(targets));
    });

    // Follow the selected person: pan to each new position while following.
    effect(() => {
      const p = this.selected();
      const to = p?.location;
      if (!p || !to || !this.follow()) return;
      const key = `${p.employeeId}|${to.lat},${to.lng}`;
      if (key === this.followedKey) return;
      this.followedKey = key;
      untracked(() => this.map()?.panTo(to));
    });

    // Fit the initial view to the team once positions arrive.
    let fitted = false;
    effect(() => {
      const pts = this.store.positions().filter((p) => p.location).map((p) => p.location!);
      if (!fitted && pts.length) {
        fitted = true;
        this.center.set(centroid(pts, DEFAULT_CENTER));
      }
    });

    // New route → rewind to the end so the full day is visible. The same route growing (live fix, today's poll) only
    // follows the end when the user is not playing or scrubbing back.
    let shown: EmployeeRoute | undefined;
    effect(() => {
      const r = this.route();
      const n = r?.points.length ?? 0;
      const before = shown?.points.length ?? 0;
      const grew = !!r && !!shown && r.employeeId === shown.employeeId && r.date === shown.date && n >= before;
      untracked(() => {
        if (!grew) {
          this.stop();
          this.playIndex.set(Math.max(0, n - 1));
        } else if (!this.playing() && this.playIndex() >= before - 1) {
          this.playIndex.set(Math.max(0, n - 1));
        }
      });
      shown = r;
    });
  }

  /** Length of a motion period in minutes (an open one runs until now). */
  motionMinutes(m: MotionSegment): number {
    return Math.max(0, Math.round(((m.to ? Date.parse(m.to) : Date.now()) - Date.parse(m.from)) / 60_000));
  }

  private time(iso: string): string {
    return new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  }

  /** 95 → "1 h 35 m", 20 → "20 m". */
  hm(mins: number): string {
    const h = Math.floor(mins / 60);
    return h ? `${h} h ${mins % 60} m` : `${mins} m`;
  }

  ago(iso: string | null): string {
    if (!iso) return '–';
    const mins = Math.round((this.now() - new Date(iso).getTime()) / 60_000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins} min ago`;
    const h = Math.floor(mins / 60);
    return `${h} h ${mins % 60} min ago`;
  }

  select(p: LivePosition | null) {
    this.hideTip();
    if (p?.employeeId !== this.selectedId()) this.roadState.set(null);
    this.selectedId.set(p?.employeeId ?? null);
    this.follow.set(true);
    this.showRoute.set(false);
    this.store.routeEmployeeId.set(null);
    // Today's trail up to now from the GPS service; from then on it grows from the live socket.
    this.store.trailEmployeeId.set(p?.employeeId ?? null);
    this.fitAfterTrail = !!p;
    if (!p) return;
    // The view is set by the fit below; the follow effect pans only on the person's next move.
    this.followedKey = p.location ? `${p.employeeId}|${p.location.lat},${p.location.lng}` : '';
    this.fitToSelection();
  }

  /**
   * Fits the map to the selected person: where they are now, today's trail and their posting branch, keeping clear of the
   * card on the right. Falls back to centring on them when the map is not ready.
   */
  private fitToSelection() {
    const p = this.selected();
    if (!p) return;
    const branchId = this.focusBranchId();
    const branch = branchId ? this.lookup.branchById().get(branchId)?.location : null;
    const pts = [...this.store.cleanTrail().fixes.map((f) => f.location), p.location, branch].filter((x): x is GeoPoint => !!x);
    const gm = this.map()?.googleMap;
    if (!pts.length) return;
    if (!gm || pts.length === 1) {
      this.center.set({ ...pts[0] });
      this.zoom.set(14);
      return;
    }
    const bounds = new google.maps.LatLngBounds();
    pts.forEach((x) => bounds.extend(x));
    const width = gm.getDiv().clientWidth;
    // The person card covers ~330 px on the right of a wide map; on a narrow map it is not worth the space.
    const right = width > 760 ? 350 : 40;
    gm.fitBounds(bounds, { top: 110, left: 50, bottom: 50, right });
    google.maps.event.addListenerOnce(gm, 'idle', () => {
      if ((gm.getZoom() ?? 0) > FIT_MAX_ZOOM) gm.setZoom(FIT_MAX_ZOOM);
    });
  }

  /** Esc: closes the hover card, else leaves focus mode. Ignored while typing, or when a menu / dialog is open. */
  onEscape(e: Event) {
    const t = e.target as HTMLElement | null;
    if (e.defaultPrevented || t?.closest('input, textarea, select, [contenteditable="true"]')) return;
    if (document.querySelector('.cdk-overlay-container .cdk-overlay-pane')) return;
    if (this.tip()) return this.hideTip();
    if (this.selectedId()) this.select(null);
  }

  /** The user (or a fit) zoomed the map. */
  onZoomChanged() {
    const z = this.map()?.getZoom();
    if (z != null) this.mapZoom.set(z);
  }

  /** Group badge clicked: zoom in so the people in it are drawn on their own. */
  zoomToGroup(people: LivePosition[]) {
    const gm = this.map()?.googleMap;
    const pts = people.map((p) => this.shownPositions().get(p.employeeId) ?? p.location).filter((x): x is GeoPoint => !!x);
    if (!gm || !pts.length) return;
    this.hideTip();
    const bounds = new google.maps.LatLngBounds();
    pts.forEach((x) => bounds.extend(x));
    gm.fitBounds(bounds, 80);
    google.maps.event.addListenerOnce(gm, 'idle', () => {
      const z = gm.getZoom() ?? 0;
      // People on the very same spot: fitBounds goes to the closest zoom; street level is enough.
      if (z > FIT_MAX_ZOOM) return gm.setZoom(FIT_MAX_ZOOM);
      // Still grouped (people standing together): go to street level, where nobody is grouped.
      if (z < GROUP_UNTIL_ZOOM && groupByScreenDistance(pts, (x) => x, z, GROUP_RADIUS_PX).groups.length) gm.setZoom(GROUP_UNTIL_ZOOM);
    });
  }

  /** Branch filter: narrows the list and the markers, and moves the map to that branch. */
  setBranch(branchId: string | null) {
    this.store.branchId.set(branchId);
    if (this.selectedId() && !this.store.positions().some((p) => p.employeeId === this.selectedId())) this.select(null);
    const branch = branchId ? this.lookup.branchById().get(branchId) : null;
    if (branch?.location) {
      this.center.set({ ...branch.location });
      this.zoom.set(11);
    } else if (!branchId) {
      const pts = this.store.positions().filter((p) => p.location).map((p) => p.location!);
      if (pts.length) this.center.set(centroid(pts, DEFAULT_CENTER));
      this.zoom.set(9);
    }
  }

  /** Shows the hover card for a branch or person marker (on hover, and on click / Enter for branches and touch screens). */
  showTip(marker: MapAdvancedMarker, kind: MapTip['kind'], id: string) {
    this.tip.set({ kind, id });
    this.infoWindow()?.open(marker, false);
  }

  hideTip() {
    if (!this.tip()) return;
    this.tip.set(null);
    this.infoWindow()?.close();
  }

  onMarkerClick(id: string) {
    if (this.selectedId() === id) return this.select(null);
    this.select(this.store.positions().find((x) => x.employeeId === id) ?? null);
  }

  /** The user moved the map: stop following the selected person until Follow is pressed. */
  onMapDrag() {
    if (this.selectedId()) this.follow.set(false);
  }

  /** Follow the selected person again and move the map to them now. */
  resumeFollow() {
    this.follow.set(true);
    const to = this.selected()?.location;
    if (to) this.map()?.panTo(to);
  }

  /**
   * Starts a glide for each marker whose position changed: from where it is drawn now (mid-glide included) to the new
   * position, eased over `GLIDE_MS`. New markers and jumps longer than `GLIDE_MAX_METERS` are placed at once.
   */
  private glideTo(targets: ReadonlyMap<string, GeoPoint>) {
    const shown = this.shownPositions();
    const next = new Map(shown);
    let changed = false;
    for (const id of shown.keys()) {
      if (!targets.has(id)) {
        next.delete(id);
        this.glides.delete(id);
        changed = true;
      }
    }
    const now = performance.now();
    for (const [id, to] of targets) {
      const glide = this.glides.get(id);
      if (glide && samePoint(glide.to, to)) continue;
      const from = shown.get(id);
      if (from && samePoint(from, to)) continue;
      if (!from || distanceMeters(from, to) > GLIDE_MAX_METERS) {
        this.glides.delete(id);
        next.set(id, to);
        changed = true;
        continue;
      }
      this.glides.set(id, { from, to, start: now });
    }
    if (changed) this.shownPositions.set(next);
    this.nextFrame();
  }

  private nextFrame() {
    if (this.frame === null && this.glides.size) this.frame = requestAnimationFrame((t) => this.step(t));
  }

  /** One animation frame: moves every gliding marker along its line (ease in-out). */
  private step(t: number) {
    this.frame = null;
    const next = new Map(this.shownPositions());
    for (const [id, g] of this.glides) {
      const k = Math.min(1, Math.max(0, (t - g.start) / GLIDE_MS));
      const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      next.set(id, { lat: g.from.lat + (g.to.lat - g.from.lat) * e, lng: g.from.lng + (g.to.lng - g.from.lng) * e });
      if (k >= 1) this.glides.delete(id);
    }
    this.shownPositions.set(next);
    this.nextFrame();
  }

  homeDistance(p: LivePosition): string | null {
    const o = this.lookup.officerById().get(p.employeeId);
    return o?.presentLocation && p.location ? formatDistance(distanceMeters(o.presentLocation, p.location)) : null;
  }

  toggleRoute() {
    const id = this.selectedId();
    if (!id) return;
    const next = !this.showRoute();
    this.showRoute.set(next);
    this.store.routeEmployeeId.set(next ? id : null);
  }

  setRouteDate(date: string) {
    if (date) this.store.routeDate.set(date);
  }

  // --- Playback controls ---------------------------------------------------------------------
  play() {
    const n = this.routePath().length;
    if (!n) return;
    if (this.playIndex() >= n - 1) this.playIndex.set(0);
    this.playing.set(true);
    this.timer = window.setInterval(() => {
      const next = this.playIndex() + 1;
      if (next >= this.routePath().length) return this.stop();
      this.playIndex.set(next);
    }, 120);
  }

  stop() {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    this.playing.set(false);
  }

  scrub(value: string) {
    this.stop();
    this.playIndex.set(+value);
  }

  refreshNow() {
    this.store.refreshPositions();
  }

  today() {
    return toDateKey();
  }
}
