import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatTooltipModule } from '@angular/material/tooltip';
import { LucideDynamicIcon } from '@lucide/angular';
import { AlertService, ApiPaths } from 'qubefin-core';
import { TrkDateField } from '../../../tracking/components/shared/date-field/trk-date-field';
import {
  TrkSelectSearch,
  matchesWords,
} from '../../../tracking/components/shared/select-search/trk-select-search';
import { GroupTransferHistoryModal } from '../../components/group-transfer-history-modal/group-transfer-history-modal';
import { GroupForTransfer, GroupTransferRow } from '../../models/group-transfer';
import { GroupTransferService } from '../../services/group-transfer-service';
import { BranchOption, CreditOfficerOption } from '../../../tracking/stores/geo-tag-store';
import { googleMapsLink, toDateKey } from '../../../tracking/utils/geo-utils';

/**
 * Group Transfer: move BC groups from one Credit Officer to another (any branch in the user's scope) from an effective date.
 * From: branch → CO → groups. To: branch → CO. Every dropdown is searchable. All selected groups move or none.
 */
@Component({
  selector: 'qfin-group-transfer',
  imports: [
    DatePipe,
    FormsModule,
    MatButtonModule,
    MatTableModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatTooltipModule,
    LucideDynamicIcon,
    TrkSelectSearch,
    TrkDateField,
  ],
  templateUrl: './group-transfer.html',
})
export class GroupTransfer {
  private readonly service = inject(GroupTransferService);
  private readonly alerts = inject(AlertService);
  private readonly dialog = inject(MatDialog);
  /** Branch and Credit Officer lookups are Tracking APIs; group transfer itself is in Global. */
  private readonly lookups = `${ApiPaths.TRACKING}`;
  private readonly base = `${ApiPaths.GLOBAL}`;

  readonly today = toDateKey();
  readonly groupColumns = [
    'select',
    'sl',
    'group',
    'orgUnit',
    'members',
    'formedOn',
    'location',
    'action',
  ];

  // ---- From / To selections ----
  readonly fromBranchId = signal<string | null>(null);
  readonly fromCoId = signal<string | null>(null);
  readonly toBranchId = signal<string | null>(null);
  readonly toCoId = signal<string | null>(null);
  readonly effectedFrom = signal(this.today);
  readonly remarks = signal('');

  // ---- Search boxes inside the dropdowns ----
  readonly fromBranchQuery = signal('');
  readonly fromCoQuery = signal('');
  readonly toBranchQuery = signal('');
  readonly toCoQuery = signal('');
  readonly groupQuery = signal('');

  // ---- Lookups ----
  private readonly branchesResource = httpResource<BranchOption[]>(
    () => `${this.lookups}/user-wise-branches`,
  );
  private readonly fromCosResource = httpResource<CreditOfficerOption[]>(() => {
    const id = this.fromBranchId();
    return id
      ? { url: `${this.lookups}/branch-wise-credit-officers`, params: { organizationUnitId: id } }
      : undefined;
  });
  private readonly toCosResource = httpResource<CreditOfficerOption[]>(() => {
    const id = this.toBranchId();
    return id
      ? { url: `${this.lookups}/branch-wise-credit-officers`, params: { organizationUnitId: id } }
      : undefined;
  });
  private readonly groupsResource = httpResource<GroupForTransfer[]>(() => {
    const coId = this.fromCoId();
    return coId ? { url: `${this.base}/group-transfers/groups`, params: { coId } } : undefined;
  });

  readonly branches = computed(() =>
    this.branchesResource.hasValue() ? (this.branchesResource.value() ?? []) : [],
  );
  readonly branchesLoading = computed(() => this.branchesResource.isLoading());
  readonly fromBranchOptions = computed(() =>
    this.branches().filter((b) => matchesWords(this.fromBranchQuery(), b.name, b.code)),
  );
  readonly toBranchOptions = computed(() =>
    this.branches().filter((b) => matchesWords(this.toBranchQuery(), b.name, b.code)),
  );

  private readonly fromCos = computed(() =>
    sortByName(
      this.fromBranchId() && this.fromCosResource.hasValue()
        ? (this.fromCosResource.value() ?? [])
        : [],
    ),
  );
  private readonly toCos = computed(() =>
    sortByName(
      this.toBranchId() && this.toCosResource.hasValue() ? (this.toCosResource.value() ?? []) : [],
    ),
  );
  readonly fromCosLoading = computed(() => this.fromCosResource.isLoading());
  readonly toCosLoading = computed(() => this.toCosResource.isLoading());
  readonly fromCoOptions = computed(() =>
    this.fromCos().filter((o) => matchesWords(this.fromCoQuery(), o.name, o.employeeCode)),
  );
  /** The current CO cannot be picked as the new one. */
  readonly toCoOptions = computed(() =>
    this.toCos().filter(
      (o) =>
        o.employeeId !== this.fromCoId() && matchesWords(this.toCoQuery(), o.name, o.employeeCode),
    ),
  );

  readonly groups = computed(() =>
    this.fromCoId() && this.groupsResource.hasValue() ? (this.groupsResource.value() ?? []) : [],
  );
  readonly groupsLoading = computed(() => this.groupsResource.isLoading());
  readonly visibleGroups = computed(() =>
    this.groups().filter((g) =>
      matchesWords(this.groupQuery(), g.name, g.code, g.esafCode, g.organizationUnitName),
    ),
  );

  // ---- Recent transfers: infinite scroll, RECENT_PAGE rows per request ----
  readonly recent = signal<GroupTransferRow[]>([]);
  readonly recentLoading = signal(false);
  /** True once a page came back short: nothing more to load. */
  readonly recentDone = signal(false);
  private recentRequest = 0;

  // ---- Selection ----
  readonly selectedIds = signal<ReadonlySet<string>>(new Set());
  readonly selectedGroups = computed(() =>
    this.groups().filter((g) => this.selectedIds().has(g.id)),
  );
  readonly selectedCount = computed(() => this.selectedGroups().length);
  /** Selected groups the search is hiding; they still move with the transfer. */
  readonly hiddenSelectedCount = computed(() => {
    const visible = new Set(this.visibleGroups().map((g) => g.id));
    return this.selectedGroups().filter((g) => !visible.has(g.id)).length;
  });
  readonly selectedMembers = computed(() =>
    this.selectedGroups().reduce((s, g) => s + g.memberCount, 0),
  );
  readonly allVisibleSelected = computed(() => {
    const visible = this.visibleGroups();
    return visible.length > 0 && visible.every((g) => this.selectedIds().has(g.id));
  });
  readonly someVisibleSelected = computed(
    () =>
      !this.allVisibleSelected() && this.visibleGroups().some((g) => this.selectedIds().has(g.id)),
  );

  readonly fromBranch = computed(
    () => this.branches().find((b) => b.id === this.fromBranchId()) ?? null,
  );
  readonly toBranch = computed(
    () => this.branches().find((b) => b.id === this.toBranchId()) ?? null,
  );
  readonly fromBranchName = computed(() => this.fromBranch()?.name ?? '');
  readonly toBranchName = computed(() => this.toBranch()?.name ?? '');
  readonly fromCo = computed(
    () => this.fromCos().find((o) => o.employeeId === this.fromCoId()) ?? null,
  );
  readonly toCo = computed(() => this.toCos().find((o) => o.employeeId === this.toCoId()) ?? null);
  readonly fromCoName = computed(() => this.fromCo()?.name ?? '');
  readonly toCoName = computed(() => this.toCo()?.name ?? '');

  readonly saving = signal(false);
  /** Why Transfer is disabled, or null when it can run. */
  readonly blockedReason = computed(() => {
    if (!this.fromBranchId() || !this.fromCoId())
      return 'Choose the current branch and Credit Officer.';
    if (!this.selectedCount()) return 'Select at least one group.';
    if (!this.toBranchId() || !this.toCoId())
      return 'Choose the branch and Credit Officer to transfer to.';
    if (this.remarks().length > 500) return 'Remarks can be at most 500 characters.';
    return null;
  });

  readonly googleMapsLink = googleMapsLink;

  // ---- Handlers ----
  onFromBranch(id: string | null) {
    this.fromBranchId.set(id);
    this.fromCoId.set(null);
    this.clearSelection();
  }

  onFromCo(id: string | null) {
    this.fromCoId.set(id);
    if (id && id === this.toCoId()) this.toCoId.set(null);
    this.clearSelection();
  }

  onToBranch(id: string | null) {
    this.toBranchId.set(id);
    this.toCoId.set(null);
  }

  toggle(groupId: string) {
    const next = new Set(this.selectedIds());
    if (next.has(groupId)) next.delete(groupId);
    else next.add(groupId);
    this.selectedIds.set(next);
  }

  toggleAllVisible() {
    const next = new Set(this.selectedIds());
    const visible = this.visibleGroups();
    if (this.allVisibleSelected()) visible.forEach((g) => next.delete(g.id));
    else visible.forEach((g) => next.add(g.id));
    this.selectedIds.set(next);
  }

  clearSelection() {
    this.selectedIds.set(new Set());
    this.groupQuery.set('');
  }

  showHistory(group: GroupForTransfer) {
    this.dialog.open(GroupTransferHistoryModal, {
      data: group,
      maxWidth: '95vw',
      panelClass: 'glass-modal',
      autoFocus: false,
    });
  }

  constructor() {
    this.loadRecent(true);
  }

  /** Loads the next page of recent transfers; reset = start again from the top. */
  loadRecent(reset = false) {
    if (!reset && (this.recentLoading() || this.recentDone())) return;
    const request = ++this.recentRequest;
    const skip = reset ? 0 : this.recent().length;
    if (reset) this.recentDone.set(false);
    this.recentLoading.set(true);
    this.service.recent(skip, RECENT_PAGE).subscribe({
      next: (rows) => {
        if (request !== this.recentRequest) return; // a newer load replaced this one
        this.recent.set(reset ? rows : [...this.recent(), ...rows]);
        this.recentDone.set(rows.length < RECENT_PAGE);
        this.recentLoading.set(false);
      },
      error: () => {
        if (request === this.recentRequest) this.recentLoading.set(false);
      },
    });
  }

  /** Infinite scroll: fetch the next page when the list is scrolled near its end. */
  onRecentScroll(event: Event) {
    const el = event.target as HTMLElement;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 80) this.loadRecent();
  }

  /** "Kanika Roy" → "KR"; "?" when nobody is chosen. */
  initials(name: string | null | undefined) {
    const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '?';
    return (
      (parts[0][0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')
    ).toUpperCase();
  }

  locationOf(g: GroupForTransfer) {
    return g.latitude != null && g.longitude != null
      ? this.googleMapsLink({ lat: g.latitude, lng: g.longitude })
      : null;
  }

  reset() {
    this.fromBranchId.set(null);
    this.fromCoId.set(null);
    this.toBranchId.set(null);
    this.toCoId.set(null);
    this.effectedFrom.set(this.today);
    this.remarks.set('');
    this.clearSelection();
  }

  async transfer() {
    if (this.blockedReason() || this.saving()) return;
    const n = this.selectedCount();
    const ok = await this.alerts.confirm(
      'Transfer groups?',
      `${n} group(s) with ${this.selectedMembers()} member(s) will move from ${this.fromCoName()} (${this.fromBranchName()}) to ${this.toCoName()} (${this.toBranchName()}) from ${formatKey(this.effectedFrom())}.`,
      'Transfer',
      'Go back',
    );
    if (!ok.isConfirmed) return;

    this.saving.set(true);
    this.service
      .transfer({
        fromOrganizationUnitId: this.fromBranchId()!,
        fromCoId: this.fromCoId()!,
        toOrganizationUnitId: this.toBranchId()!,
        toCoId: this.toCoId()!,
        effectedFrom: this.effectedFrom(),
        remarks: this.remarks().trim() || null,
        groupIds: [...this.selectedIds()],
      })
      .subscribe({
        next: (message) => {
          this.saving.set(false);
          this.alerts.success('Groups transferred', message || `${n} group(s) transferred.`);
          this.clearSelection();
          this.groupsResource.reload();
          this.loadRecent(true);
        },
        error: (err: any) => {
          this.saving.set(false);
        },
      });
  }
}

const RECENT_PAGE = 20;

function sortByName<T extends { name: string }>(list: T[]): T[] {
  return [...list].sort((a, b) => a.name.localeCompare(b.name));
}

/** "2026-12-15" → "15/12/2026" */
function formatKey(key: string): string {
  if (!key) return 'the chosen date';
  const [y, m, d] = key.split('-');
  return `${d}/${m}/${y}`;
}
