import { unitIdsOf } from '../../models/field-officer';
import { DatePipe, DecimalPipe, NgClass } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatSelectModule } from '@angular/material/select';
import { MatSortModule, Sort } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { AlertService } from 'qubefin-core';
import { OdMember, OdMemberSortOn } from '../../models/od-member';
import { OdMemberService } from '../../services/od-member-service';
import { OdMemberStore } from '../../stores/od-member-store';
import { TrackingLookupStore } from '../../stores/tracking-lookup-store';
import { JobStore } from '../../stores/job-store';
import { AddOdToJobRequest } from '../../models/od-member';
import { googleMapsLink } from '../../utils/geo-utils';
import { JOB_TASK_STATUS, Tone } from '../../utils/tracking-labels';
import { DPD_RANGES, dpdRangeOf } from '../../utils/dpd';
import { AddToJobDialog, AddToJobDialogData } from '../../components/jobs/add-to-job-dialog/add-to-job-dialog';
import { TrackingChip } from '../../components/shared/tracking-chip/tracking-chip';

@Component({
  selector: 'qfin-od-members',
  imports: [
    NgClass,
    DatePipe,
    DecimalPipe,
    FormsModule,
    RouterLink,
    MatTableModule,
    MatSortModule,
    MatPaginatorModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatTooltipModule,
    LucideDynamicIcon,
    TrackingChip,
  ],
  templateUrl: './od-members.html',
})
export class OdMembers {
  readonly store = inject(OdMemberStore);
  readonly lookup = inject(TrackingLookupStore);
  private readonly jobStore = inject(JobStore);
  private readonly service = inject(OdMemberService);
  private readonly alerts = inject(AlertService);
  private readonly dialog = inject(MatDialog);

  /** Widened for mat-table rows, which are typed `any` in templates. */
  readonly JOB_TASK_STATUS: Record<string, Tone> = JOB_TASK_STATUS;
  readonly googleMapsLink = googleMapsLink;
  readonly DPD_RANGES = DPD_RANGES;
  readonly columns = ['select', 'memberName', 'group', 'overdueAmount', 'dpd', 'home', 'followUp'];

  readonly searchDraft = signal(this.store.searchText());
  readonly selected = signal<Map<string, OdMember>>(new Map());

  /**
   * Credit Officers for the filter (in the chosen branch). The mapping of a member / group to a CO is for filtering only:
   * it does not limit who can be given the follow-up.
   */
  readonly creditOfficers = computed(() => {
    const branchId = this.store.branchId();
    return this.lookup
      .officers()
      .filter((o) => o.role === 'Credit Officer' && (!branchId || unitIdsOf(o).includes(branchId)))
      .sort((a, b) => a.name.localeCompare(b.name));
  });
  /** The group list needs a branch or a Credit Officer first, unless the user's scope is a single branch. */
  readonly groupHint = computed(() => (!this.store.branchId() && !this.store.creditOfficerId() && this.lookup.branches().length !== 1 ? 'Choose a branch or Credit Officer first' : null));

  constructor() {
    effect(() => this.store.groupsEnabled.set(this.lookup.branches().length === 1));
  }

  onBranch(branchId: string | null) {
    this.store.setBranch(branchId, (id) => {
      const o = this.lookup.officerById().get(id);
      return o ? unitIdsOf(o) : undefined;
    });
  }

  readonly selectedCount = computed(() => this.selected().size);
  readonly selectedAmount = computed(() => [...this.selected().values()].reduce((s, c) => s + c.overdueAmount, 0));
  readonly assignableRows = computed(() => this.store.members().filter((c) => this.canAssign(c)));
  readonly allSelected = computed(() => this.assignableRows().length > 0 && this.assignableRows().every((c) => this.selected().has(c.id)));

  hasOpenFollowUp(c: OdMember) {
    return c.followUp?.status === 'Pending';
  }

  /** Home geo-tagged but not verified yet: badge only, can still be put in a job (Dec 2026). */
  isUnverified(c: OdMember) {
    return !!c.homeLocation && !c.locationVerified;
  }

  /**
   * Every member can be selected (Dec 2026): one whose home is not geo-tagged gets a task with no location, one whose
   * location is not verified a task at the unverified location. A member pending with someone already can still be
   * added for another person (only the same person twice is refused, in the dialog).
   */
  canAssign(_c: OdMember) {
    return true;
  }

  /** A note on the row, for the checkbox tooltip. */
  blockedReason(c: OdMember): string {
    if (!c.homeLocation) return 'Home not geo-tagged yet: the follow-up will have no location';
    if (!c.locationVerified) return 'Location not verified yet: the follow-up uses the unverified home location';
    if (c.pendingWith.length) return 'Already pending with ' + c.pendingWith.map((p) => `${p.assigneeName} (${p.jobCode})`).join(', ') + '. Can still be added for someone else.';
    return '';
  }

  /** Same ranges as the DPD filter (`utils/dpd.ts`). */
  dpdClass(dpd: number) {
    switch (dpdRangeOf(dpd).value) {
      case 'Over90':
        return 'bg-rose-600 text-white';
      case 'Days61To90':
        return 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300';
      case 'Days31To60':
        return 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300';
      default:
        return 'bg-slate-100 text-slate-600 dark:bg-slate-500/15 dark:text-slate-300';
    }
  }

  toggle(c: OdMember, checked: boolean) {
    const next = new Map(this.selected());
    if (checked) next.set(c.id, c);
    else next.delete(c.id);
    this.selected.set(next);
  }

  toggleAll(checked: boolean) {
    const next = new Map(this.selected());
    this.assignableRows().forEach((c) => (checked ? next.set(c.id, c) : next.delete(c.id)));
    this.selected.set(next);
  }

  clearSelection() {
    this.selected.set(new Map());
  }

  applySearch() {
    this.store.setFilter(this.store.searchText, this.searchDraft().trim());
  }

  onPage(e: PageEvent) {
    this.store.pageSize.set(e.pageSize);
    this.store.pageIndex.set(e.pageIndex);
  }

  onSort(e: Sort) {
    // Sortable columns are memberName, overdueAmount and dpd: the API's three sortOn values.
    this.store.sortOn.set(e.active as OdMemberSortOn);
    this.store.setFilter(this.store.sortDirection, (e.direction || 'desc') as 'asc' | 'desc');
  }

  addToJob() {
    const picked = [...this.selected().values()];
    if (!picked.length) return;
    this.dialog
      .open<AddToJobDialog, AddToJobDialogData, AddOdToJobRequest>(AddToJobDialog, {
        data: { members: picked },
        panelClass: 'glass-modal',
        maxWidth: '96vw',
      })
      .afterClosed()
      .subscribe((req) => {
        if (!req) return;
        // Saved through C1 (new job) or C2 (existing job): the API answers with a message; notes ("also pending with …")
        // and skipped members are in it. Nothing added → 400 popup.
        this.service.addToJob(req, picked).subscribe(({ message }) => {
          this.clearSelection();
          this.store.refresh();
          this.jobStore.refreshList();
          if (/note:|skipped/i.test(message)) this.alerts.warning('Added to job', message);
          else this.alerts.success('Added to job', message);
        });
      });
  }
}
