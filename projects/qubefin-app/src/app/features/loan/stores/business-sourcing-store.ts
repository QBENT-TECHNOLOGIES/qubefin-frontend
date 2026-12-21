import { httpResource } from '@angular/common/http';
import { computed, DestroyRef, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ApiPaths, EMPTY_UUID } from 'qubefin-core';
import { catchError, forkJoin, from, map, mergeMap, of, Subscription, switchMap } from 'rxjs';
import {
  GroupKycFilter,
  IAadhaarDetails,
  IGroupKycSummary,
  IMemberKycStatus,
  ISourcingMember,
  IVoterIdVerifyResponse,
  KycWorkspaceStep,
  MemberKycFilter,
  SourcingMode,
} from '../models/business-sourcing';
import { IGroupDetail, IGroupListItem } from '../../global/models/group';
import { ICicResult, IIncomeExpense, ILoanRequirement } from '../models/loan-lead';
import { BusinessSourcingService } from '../services/business-sourcing-service';
import { isKycVerified } from '../utils/business-sourcing-utils';

// The group row of the Business Sourcing list: the group with its KYC counts (undefined while loading).
export interface ISourcingGroupRow extends IGroupListItem {
  summary: IGroupKycSummary | undefined;
}

// groups/search accepts a page size of 1 to 100.
const GROUP_PAGE_SIZE = 100;

const STAGE_RANK =['ApplicationForm', 'PersonalInfo', 'Aadhaar', 'VoterId', 'BankAccount', 'Completed'];

function compare(a: string | number, b: string | number, dir: 1 | -1) {
  return (a < b ? -1 : a > b ? 1 : 0) * dir;
}

@Injectable({
  providedIn: 'root',
})
export class BusinessSourcingStore {
  private readonly service = inject(BusinessSourcingService);

  // ===========================
  // Groups (Business Sourcing home). A user's groups are few (a Credit Officer has ~10-40), so they are
  // loaded once and searched, filtered, sorted and paged on the client together with their KYC counts.
  // ===========================
  readonly groupSearch = signal('');
  readonly groupKycFilter = signal<GroupKycFilter>('All');
  readonly groupPageIndex = signal(0);
  readonly groupPageSize = signal(10);
  readonly groupSortOn = signal('name');
  readonly groupSortDirection = signal<'asc' | 'desc'>('asc');

  // All the user's groups (search, sort and paging run on the client). groups/search allows at most 100 a page,
  // so the first page tells the total and the other pages are read together.
  readonly groupsResource = rxResource<{ results: IGroupListItem[]; totalRecords: number }, unknown>({
    stream: () =>
      this.service.searchGroups(0, GROUP_PAGE_SIZE).pipe(
        switchMap((first) => {
          const total = first?.totalRecords ?? 0;
          const pages = Math.ceil(total / GROUP_PAGE_SIZE);
          if (pages <= 1) return of(first);
          const rest = Array.from({ length: pages - 1 }, (_, i) => this.service.searchGroups(i + 1, GROUP_PAGE_SIZE));
          return forkJoin(rest).pipe(
            map((more) => ({ results: [...first.results, ...more.flatMap((p) => p?.results ?? [])], totalRecords: total })),
          );
        }),
      ),
  });

  readonly allGroups = computed(() => this.groupsResource.value()?.results ?? []);
  readonly groupsLoading = computed(() => this.groupsResource.isLoading());
  readonly groupsError = computed(() => this.groupsResource.error());
  // The server's reason (400: errors[0], else title / message), shown under "Unable to load groups."
  readonly groupsErrorMessage = computed(() => {
    const err = this.groupsResource.error() as { error?: { errors?: string[]; title?: string; message?: string } } | undefined;
    return err?.error?.errors?.[0] ?? err?.error?.message ?? err?.error?.title ?? null;
  });

  // KYC counts per group id, filled in the background (4 groups at a time).
  readonly summaries = signal<Record<string, IGroupKycSummary>>({});
  private readonly summarySubs = new Subscription();
  private readonly summaryLoading = new Set<string>();

  readonly groupRows = computed<ISourcingGroupRow[]>(() => {
    const s = this.summaries();
    return this.allGroups().map((g) => ({ ...g, summary: s[g.id] }));
  });

  readonly filteredGroups = computed(() => {
    const text = this.groupSearch().trim().toLowerCase();
    const filter = this.groupKycFilter();
    const rows = this.groupRows().filter((g) => {
      if (text && !g.name.toLowerCase().includes(text) && !g.code.toLowerCase().includes(text)) return false;
      if (filter === 'HasPending') return !!g.summary && g.summary.pending > 0;
      if (filter === 'AllVerified') return !!g.summary && g.summary.members > 0 && g.summary.pending === 0;
      return true;
    });
    const dir = this.groupSortDirection() === 'asc' ? 1 : -1;
    const key = this.groupSortOn();
    const value = (g: ISourcingGroupRow): string | number => {
      switch (key) {
        case 'code':
          return g.code;
        case 'location':
          return (g.areaName ?? '').toLowerCase();
        case 'members':
          return g.summary?.members ?? -1;
        case 'progress':
          return g.summary?.members ? g.summary.verified / g.summary.members : -1;
        case 'pending':
          return g.summary?.pending ?? -1;
        default:
          return g.name.toLowerCase();
      }
    };
    return [...rows].sort((a, b) => compare(value(a), value(b), dir));
  });

  readonly pagedGroups = computed(() => {
    const start = this.groupPageIndex() * this.groupPageSize();
    return this.filteredGroups().slice(start, start + this.groupPageSize());
  });

  // KPI strip
  readonly totalGroups = computed(() => this.allGroups().length);
  readonly summariesLoaded = computed(() => this.allGroups().filter((g) => this.summaries()[g.id]).length);
  readonly totalMembers = computed(() => this.sumOf('members'));
  readonly totalVerified = computed(() => this.sumOf('verified'));
  readonly totalPending = computed(() => this.sumOf('pending'));

  private sumOf(key: keyof IGroupKycSummary) {
    const s = this.summaries();
    return this.allGroups().reduce((sum, g) => sum + (s[g.id]?.[key] ?? 0), 0);
  }

  // ===========================
  // Home (Groups / Individual) and the Individual member list
  // ===========================
  readonly mode = signal<SourcingMode>('home');

  readonly summaryResource = rxResource({ stream: () => this.service.getMemberSourcingSummary() });
  readonly individualSummary = computed(() => (this.summaryResource.hasValue() ? this.summaryResource.value() : undefined));

  readonly individualSearch = signal('');
  readonly individualPageIndex = signal(0);
  readonly individualPageSize = signal(10);

  // Only while the Individual list is open: one page of members the user can see (the server pages and searches).
  readonly individualResource = rxResource({
    params: () =>
      this.mode() === 'individual'
        ? { text: this.individualSearch(), page: this.individualPageIndex(), size: this.individualPageSize() }
        : undefined,
    stream: ({ params }) => this.service.searchMembers(params.text, params.page, params.size),
  });
  readonly individualMembers = computed<ISourcingMember[]>(() =>
    (this.individualResource.hasValue() ? this.individualResource.value()?.members ?? [] : []).map((m) => ({
      id: m.id,
      code: m.code,
      fullName: m.fullName,
      mobileNo: m.mobileNo,
      maskedAadhaarNo: null,
      kyc: null,
      branchName: m.branchName,
      creditOfficerName: m.creditOfficerName,
      creditOfficerCode: m.creditOfficerCode,
    })),
  );
  readonly individualTotal = computed(() => (this.individualResource.hasValue() ? this.individualResource.value()?.totalRecords ?? 0 : 0));
  readonly individualLoading = computed(() => this.individualResource.isLoading());
  readonly individualError = computed(() => this.individualResource.error());

  // ===========================
  // Members of a group, joined with their KYC status
  // ===========================
  private readonly groupId = signal<string | undefined>(undefined);

  readonly groupResource = httpResource<IGroupDetail>(() => {
    const id = this.groupId();
    return id ? `${ApiPaths.GLOBAL}/groups/${id}` : undefined;
  });
  readonly group = computed(() => this.groupResource.value());

  readonly membersResource = rxResource({
    params: () => this.groupId(),
    stream: ({ params: groupId }) => this.service.getGroupMembersWithKyc(groupId),
  });

  readonly members = computed(() => (this.membersResource.hasValue() ? this.membersResource.value() : []));
  readonly membersLoading = computed(() => this.membersResource.isLoading());
  readonly membersError = computed(() => this.membersResource.error());
  readonly verifiedCount = computed(() => this.members().filter((m) => isKycVerified(m.kyc)).length);
  readonly pendingCount = computed(() => this.members().length - this.verifiedCount());

  readonly memberSearch = signal('');
  readonly memberFilter = signal<MemberKycFilter>('All');
  readonly memberPageIndex = signal(0);
  readonly memberPageSize = signal(10);
  readonly memberSortOn = signal('name');
  readonly memberSortDirection = signal<'asc' | 'desc'>('asc');

  readonly filteredMembers = computed(() => {
    const text = this.memberSearch().trim().toLowerCase();
    const filter = this.memberFilter();
    const rows = this.members().filter((m) => {
      if (filter === 'Verified' && !isKycVerified(m.kyc)) return false;
      if (filter === 'Pending' && isKycVerified(m.kyc)) return false;
      if (!text) return true;
      return m.fullName.toLowerCase().includes(text) || (m.code ?? '').toLowerCase().includes(text);
    });
    const dir = this.memberSortDirection() === 'asc' ? 1 : -1;
    const key = this.memberSortOn();
    const value = (m: ISourcingMember): string | number =>
      key === 'code' ? (m.code ?? '') : key === 'stage' ? STAGE_RANK.indexOf(m.kyc?.stage ?? '') : m.fullName.toLowerCase();
    return [...rows].sort((a, b) => compare(value(a), value(b), dir));
  });

  readonly pagedMembers = computed(() => {
    const start = this.memberPageIndex() * this.memberPageSize();
    return this.filteredMembers().slice(start, start + this.memberPageSize());
  });

  // ===========================
  // The member in the KYC workspace
  // ===========================
  private readonly memberId = signal<string | undefined>(undefined);

  readonly kycStatusResource = httpResource<IMemberKycStatus>(() => {
    const id = this.memberId();
    return id ? `${ApiPaths.GLOBAL}/members/${id}/kyc-status` : undefined;
  });
  readonly kycStatus = computed(() => (this.kycStatusResource.hasValue() ? this.kycStatusResource.value() : undefined));
  readonly kycStatusLoading = computed(() => this.kycStatusResource.isLoading());

  // What the Review screen shows after the flow. The backend keeps only the verified flags and
  // the masked numbers, so the fetched Aadhaar details / Voter ID result are kept for this session.
  readonly aadhaarDetails = signal<Record<string, IAadhaarDetails>>({});
  readonly aadhaarIsMock = signal<Record<string, boolean>>({});
  readonly voterResult = signal<Record<string, IVoterIdVerifyResponse>>({});
  readonly voterFiles = signal<Record<string, { front: string | null; back: string | null }>>({});
  // Review & confirm has no backend flag: kept for this session per member.
  readonly reviewConfirmed = signal<Record<string, boolean>>({});
  // Loan Requirement and Income & Expense (mock API): the saved record per member, for the step navigation.
  readonly loanRequirements = signal<Record<string, ILoanRequirement>>({});
  readonly incomeExpenses = signal<Record<string, IIncomeExpense>>({});
  // Credit check result and the submitted application per member (mock, this session).
  readonly cicResults = signal<Record<string, ICicResult>>({});
  readonly submittedApplications = signal<Record<string, string>>({}); // memberId → application no

  constructor() {
    // Load the KYC counts of groups that do not have them yet.
    effect(() => {
      const ids = this.allGroups().map((g) => g.id);
      untracked(() => this.loadSummaries(ids));
    });
    inject(DestroyRef).onDestroy(() => this.summarySubs.unsubscribe());
  }

  private loadSummaries(groupIds: string[]) {
    const missing = groupIds.filter((id) => !this.summaries()[id] && !this.summaryLoading.has(id));
    if (!missing.length) return;
    missing.forEach((id) => this.summaryLoading.add(id));
    // One call per 500 groups (the backend's limit).
    const chunks: string[][] = [];
    for (let i = 0; i < missing.length; i += 500) chunks.push(missing.slice(i, i + 500));
    this.summarySubs.add(from(chunks)
      .pipe(
        mergeMap((ids) =>
          this.service.getGroupsKycSummary(ids).pipe(
            catchError(() => {
              ids.forEach((id) => this.summaryLoading.delete(id));
              return of([]);
            }),
          ),
        ),
      )
      .subscribe((rows) => {
        if (!rows.length) return;
        const next: Record<string, IGroupKycSummary> = {};
        for (const r of rows) {
          this.summaryLoading.delete(r.groupId);
          next[r.groupId] = { members: r.members, verified: r.verified, pending: r.pending };
        }
        this.summaries.update((s) => ({ ...s, ...next }));
      }));
  }

  // ===========================
  // Actions
  // ===========================
  setGroupSearch(text: string) {
    this.groupSearch.set(text);
    this.groupPageIndex.set(0);
  }

  setGroupKycFilter(filter: GroupKycFilter) {
    this.groupKycFilter.set(filter);
    this.groupPageIndex.set(0);
  }

  setGroupPage(index: number, size: number) {
    this.groupPageIndex.set(index);
    this.groupPageSize.set(size);
  }

  setGroupSort(sort: string, direction: 'asc' | 'desc') {
    this.groupSortOn.set(sort);
    this.groupSortDirection.set(direction);
    this.groupPageIndex.set(0);
  }

  refreshGroups() {
    this.summaries.set({});
    this.groupsResource.reload();
  }

  setGroupId(id: string | undefined) {
    if (this.groupId() !== id) {
      this.groupId.set(id);
      this.memberSearch.set('');
      this.memberFilter.set('All');
      this.memberPageIndex.set(0);
    }
  }

  setMemberSearch(text: string) {
    this.memberSearch.set(text);
    this.memberPageIndex.set(0);
  }

  setMemberFilter(filter: MemberKycFilter) {
    this.memberFilter.set(filter);
    this.memberPageIndex.set(0);
  }

  setMemberPage(index: number, size: number) {
    this.memberPageIndex.set(index);
    this.memberPageSize.set(size);
  }

  setMemberSort(sort: string, direction: 'asc' | 'desc') {
    this.memberSortOn.set(sort);
    this.memberSortDirection.set(direction);
    this.memberPageIndex.set(0);
  }

  setMemberId(id: string | undefined) {
    if (this.memberId() !== id) {
      this.memberId.set(id);
    }
  }

  refreshMembers() {
    this.membersResource.reload();
  }

  // After a KYC step: the member, the member list and the group's counts change.
  refreshKycStatus() {
    this.kycStatusResource.reload();
    this.membersResource.reload();
    const groupId = this.kycStatus()?.groupId;
    if (groupId) {
      this.summaries.update((s) => {
        const next = { ...s };
        delete next[groupId];
        return next;
      });
      this.loadSummaries([groupId]);
    }
  }

  saveAadhaarDetails(memberId: string, details: IAadhaarDetails, isMock: boolean) {
    this.aadhaarDetails.update((s) => ({ ...s, [memberId]: details }));
    this.aadhaarIsMock.update((s) => ({ ...s, [memberId]: isMock }));
  }

  saveVoterResult(memberId: string, result: IVoterIdVerifyResponse, front: string | null, back: string | null) {
    this.voterResult.update((s) => ({ ...s, [memberId]: result }));
    this.voterFiles.update((s) => ({ ...s, [memberId]: { front, back } }));
  }

  saveLoanRequirement(value: ILoanRequirement) {
    this.loanRequirements.update((s) => ({ ...s, [value.memberId]: value }));
  }

  saveIncomeExpense(value: IIncomeExpense) {
    this.incomeExpenses.update((s) => ({ ...s, [value.memberId]: value }));
  }

  saveCicResult(value: ICicResult) {
    this.cicResults.update((s) => ({ ...s, [value.memberId]: value }));
  }

  markSubmitted(memberId: string, applicationNo: string) {
    this.submittedApplications.update((s) => ({ ...s, [memberId]: applicationNo }));
  }

  confirmReview(memberId: string) {
    this.reviewConfirmed.update((s) => ({ ...s, [memberId]: true }));
  }

  // ===========================
  // Navigation (one route: what is open is kept here, not in the URL)
  // ===========================
  readonly selectedGroupId = computed(() => this.groupId() ?? EMPTY_UUID);
  readonly selectedMemberId = computed(() => this.memberId() ?? EMPTY_UUID);
  readonly kycStep = signal<KycWorkspaceStep>('aadhaar');
  // Consent (0) · OTP (1) · eKYC (2) inside the Aadhaar step, shown in the step navigation.
  readonly aadhaarSubStep = signal<0 | 1 | 2>(0);

  openMode(mode: SourcingMode) {
    this.setMemberId(undefined);
    this.setGroupId(undefined);
    this.mode.set(mode);
  }

  setIndividualSearch(text: string) {
    this.individualSearch.set(text);
    this.individualPageIndex.set(0);
  }

  setIndividualPage(index: number, size: number) {
    this.individualPageIndex.set(index);
    this.individualPageSize.set(size);
  }

  // The list rows carry no KYC state, so it is read first and the workspace opens on the next step to do.
  openIndividualMember(member: ISourcingMember) {
    this.service.getKycStatus(member.id).subscribe({
      next: (kyc) => this.openMember({ ...member, kyc }),
      error: () => this.openMember(member),
    });
  }

  openGroup(groupId: string) {
    this.setMemberId(undefined);
    this.setGroupId(groupId);
  }

  closeGroup() {
    this.setMemberId(undefined);
    this.setGroupId(undefined);
  }

  // Opens the KYC workspace on the next step still to do.
  openMember(member: ISourcingMember) {
    const kyc = member.kyc;
    let step: KycWorkspaceStep = 'aadhaar';
    if (this.cicResults()[member.id]) step = 'application';
    else if (this.incomeExpenses()[member.id]) step = 'credit';
    else if (this.loanRequirements()[member.id]) step = 'income';
    else if (this.reviewConfirmed()[member.id] || kyc?.bankAccount?.isVerified) step = 'loan';
    else if (isKycVerified(kyc)) step = 'profile';
    else if (kyc?.aadhaar?.verified) step = 'documents';
    this.kycStep.set(step);
    this.setMemberId(member.id);
  }

  closeMember() {
    this.setMemberId(undefined);
  }

  goToStep(step: KycWorkspaceStep) {
    this.kycStep.set(step);
  }
}
