import { Component, DestroyRef, computed, inject, input, model, signal } from '@angular/core';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatTooltipModule } from '@angular/material/tooltip';
import { LucideDynamicIcon } from '@lucide/angular';
import { Subscription } from 'rxjs';
import { EmployeeGeoTag } from '../../../models/geo-tag';
import { TrackingBranch } from '../../../models/geo';
import { TaskTarget } from '../../../models/job';
import { GeoTagService } from '../../../services/geo-tag-service';
import { TrackingLookupStore } from '../../../stores/tracking-lookup-store';
import { NO_LOCATION, targetKey } from '../../../utils/job-rules';
import { TASK_TYPE } from '../../../utils/tracking-labels';

const PAGE_SIZE = 30;
const SEARCH_DELAY_MS = 300;

/**
 * Picks employees for Employee Visit tasks (go to the employee's home and geo-tag it), from
 * `POST geo-tags/employees/search`. Defaults to employees whose home is not tagged yet; "Home tagged" lists the others,
 * view only (product owner, 4 Dec 2026: a tagged home cannot get a visit). Any branch's employee may be visited by anyone,
 * so there is no branch lock: the task records the employee's own branch, found by name (the API sends `organizationUnit`
 * as a name only), and does not count for the job's branch rule (`branchRuleIds`).
 */
@Component({
  selector: 'qfin-employee-home-picker',
  imports: [MatCheckboxModule, MatTooltipModule, LucideDynamicIcon],
  templateUrl: './employee-home-picker.html',
})
export class EmployeeHomePicker {
  private readonly api = inject(GeoTagService);
  private readonly lookup = inject(TrackingLookupStore);

  /** Ticked employees (two-way). */
  readonly selected = model<EmployeeGeoTag[]>([]);
  /** Task keys already in the list or the job (`targetKey`), locked here. */
  readonly takenKeys = input<ReadonlySet<string>>(new Set());

  readonly TASK_TYPE = TASK_TYPE;
  readonly NO_LOCATION = NO_LOCATION;

  readonly searchText = signal('');
  /** Sent as `isLocationTagged`. */
  readonly tagged = signal(false);
  readonly items = signal<EmployeeGeoTag[]>([]);
  readonly total = signal(0);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  readonly hasMore = computed(() => this.items().length < this.total());
  readonly selectedIds = computed(() => new Set(this.selected().map((e) => e.id)));
  readonly selectableShown = computed(() => this.items().filter((e) => !this.blockedReason(e) && !this.selectedIds().has(e.id)));
  /** Branches by lower-cased name, to turn `organizationUnit` into a branch id. */
  private readonly branchByName = computed(() => new Map(this.lookup.branches().map((b) => [b.name.trim().toLowerCase(), b])));

  private pageIndex = 0;
  private sub?: Subscription;
  private searchTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    this.reload();
    inject(DestroyRef).onDestroy(() => {
      this.sub?.unsubscribe();
      clearTimeout(this.searchTimer);
    });
  }

  /** The task target this employee would get (as the backend stores it: kind `Employee`, radius 100 m, no location yet). */
  static targetOf(e: EmployeeGeoTag, branch: Pick<TrackingBranch, 'id' | 'name'> | null): TaskTarget {
    return {
      kind: 'Employee',
      originRefId: e.id,
      targetName: e.employeeName,
      targetLocation: null,
      organizationUnitId: branch?.id ?? '',
      branchName: branch?.name ?? e.organizationUnit ?? '',
      radiusMeters: 100,
    };
  }

  branchOf(e: EmployeeGeoTag): TrackingBranch | null {
    return this.branchByName().get((e.organizationUnit ?? '').trim().toLowerCase()) ?? null;
  }

  blockedReason(e: EmployeeGeoTag): string | null {
    if (e.isLocationAvailable) return 'home already tagged';
    if (this.takenKeys().has(targetKey('EmployeeVisit', EmployeeHomePicker.targetOf(e, null)))) return 'already in the task list';
    // The task must name a branch id, and the API only sends the unit's name: Head Office / area staff cannot be resolved yet.
    if (!this.branchOf(e)) return e.organizationUnit ? `${e.organizationUnit} has no branch id yet` : 'no branch set';
    return null;
  }

  isSelected(e: EmployeeGeoTag) {
    return this.selectedIds().has(e.id);
  }

  toggle(e: EmployeeGeoTag) {
    if (this.isSelected(e)) this.selected.update((list) => list.filter((x) => x.id !== e.id));
    else if (!this.blockedReason(e)) this.selected.update((list) => [...list, e]);
  }
  selectShown() {
    const add = this.selectableShown();
    if (add.length) this.selected.update((list) => [...list, ...add]);
  }

  clear() {
    this.selected.set([]);
  }

  setTagged(v: boolean) {
    if (this.tagged() === v) return;
    this.tagged.set(v);
    this.reload();
  }

  onSearchInput(v: string) {
    this.searchText.set(v);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.reload(), SEARCH_DELAY_MS);
  }

  reload() {
    this.load(0, true);
  }

  loadMore() {
    if (this.loading() || !this.hasMore()) return;
    this.load(this.pageIndex + 1, false);
  }

  onListScroll(ev: Event) {
    const el = ev.target as HTMLElement;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 120) this.loadMore();
  }

  private load(pageIndex: number, replace: boolean) {
    this.sub?.unsubscribe();
    this.loading.set(true);
    this.error.set(null);
    if (replace) {
      this.items.set([]);
      this.total.set(0);
    }
    this.sub = this.api
      .searchEmployees({ searchText: this.searchText().trim() || null, isLocationTagged: this.tagged(), pageIndex, pageSize: PAGE_SIZE })
      .subscribe({
        next: (r) => {
          this.pageIndex = pageIndex;
          const page = r?.items ?? [];
          this.items.update((list) => (replace ? page : [...list, ...page.filter((e) => !list.some((x) => x.id === e.id))]));
          this.total.set(r?.totalRecords ?? page.length);
          this.loading.set(false);
        },
        error: () => {
          this.error.set('Could not load employees.');
          this.loading.set(false);
        },
      });
  }
}
