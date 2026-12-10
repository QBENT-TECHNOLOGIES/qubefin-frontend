import { httpResource } from '@angular/common/http';
import { computed, Injectable, signal } from '@angular/core';
import { ApiPaths, EMPTY_UUID } from 'qubefin-core';
import { ICanCreateSurvey, ICreditOfficer, ISurveyDetail, ISurveySearchResult } from '../models/survey';

@Injectable({
  providedIn: 'root',
})
export class SurveyStore {
  // ===========================
  // ApiBase Path
  // ===========================
  private readonly basePath = `${ApiPaths.GLOBAL}/surveys`;

  // ===========================
  // List State
  // ===========================
  private readonly surveyId = signal<string | undefined>(undefined);

  // ===========================
  // List Resource
  // ===========================
  readonly searchQuery = signal('');
  // Filters of the list (empty / null = no filter).
  readonly surveyType = signal('');
  readonly surveyStatus = signal('');
  readonly surveyFrom = signal<string | null>(null);
  readonly surveyTo = signal<string | null>(null);
  readonly pageIndex = signal(0);
  readonly pageSize = signal(10);
  readonly sortOn = signal('assignedFrom');
  readonly sortDirection = signal<'asc' | 'desc'>('desc');

  // ===========================
  // List Api Call And Response
  // ===========================
  readonly surveyUnitsResource = httpResource<{
    results: ISurveySearchResult[];
    totalRecords: number;
  }>(() => ({
    url: `${this.basePath}` + '/search',
    method: 'POST',
    body: {
      searchText: this.searchQuery(),
      surveyType: this.surveyType() || null,
      status: this.surveyStatus() || null,
      surveyFrom: this.surveyFrom(),
      surveyTo: this.surveyTo(),
      sortOn: this.sortOn(),
      sortDirection: this.sortDirection(),
      pageIndex: this.pageIndex(),
      pageSize: this.pageSize(),
    },
  }));

  // ===========================
  // Preparing Data
  // ===========================

  readonly surveyUnits = computed(() =>
    (this.surveyUnitsResource.value()?.results ?? []).map(this.normalizeListItem),
  );

  readonly totalRecords = computed(() => this.surveyUnitsResource.value()?.totalRecords ?? 0);

  // ===========================
  // Loading And Error of the List Api
  // ===========================

  readonly loading = computed(() => this.surveyUnitsResource.isLoading());
  readonly error = computed(() => this.surveyUnitsResource.error());

  // ===========================
  // Can The User Add A Survey (only the Committee Lead can)
  // ===========================
  readonly canCreateResource = httpResource<ICanCreateSurvey>(() => `${this.basePath}/can-create`);
  readonly canCreateBranchSurvey = computed(() => this.canCreateResource.value()?.canCreateBranchSurvey ?? false);
  readonly canCreateGroupSurvey = computed(() => this.canCreateResource.value()?.canCreateGroupSurvey ?? false);
  readonly canCreateSurvey = computed(() => this.canCreateBranchSurvey() || this.canCreateGroupSurvey());
  // The branch the user is in charge of (Group Survey).
  readonly inchargeBranchId = computed(() => this.canCreateResource.value()?.inchargeBranchId ?? null);
  readonly inchargeBranchName = computed(() => this.canCreateResource.value()?.inchargeBranchName ?? null);
  // The company of that branch (a Group Survey takes it).
  readonly inchargeBranchCompanyId = computed(() => this.canCreateResource.value()?.inchargeBranchCompanyId ?? null);
  readonly inchargeBranchCompanyName = computed(() => this.canCreateResource.value()?.inchargeBranchCompanyName ?? null);

  // Credit Officers of that branch who can be assigned to a new Group Survey.
  readonly creditOfficersResource = httpResource<ICreditOfficer[]>(() =>
    this.canCreateGroupSurvey() ? `${this.basePath}/credit-officers` : undefined,
  );
  readonly creditOfficers = computed(() => this.creditOfficersResource.value() ?? []);

  // ===========================
  // Detail Api Call And Response
  // ===========================

  readonly surveyUnitResource = httpResource<ISurveyDetail>(() => {
    const id = this.surveyId();

    return id && id !== EMPTY_UUID ? `${this.basePath}/${id}` : undefined;
  });

  // ===========================
  // Preparing Data
  // ===========================
  readonly surveyUnit = computed(() => {
    const item = this.surveyUnitResource.value();
    return item ? this.normalizeItem(item) : undefined;
  });

  // ===========================
  // Loading And Error of the Detail Api
  // ===========================

  readonly surveyUnitLoading = computed(() => this.surveyUnitResource.isLoading());
  readonly surveyUnitError = computed(() => this.surveyUnitResource.error());

  // ===========================
  // List Actions
  // ===========================

  setSearchQuery(query: string) {
    this.searchQuery.set(query);
    this.pageIndex.set(0);
  }

  // Applies the text search and the filters together (one list call).
  setFilters(filters: { searchText: string; surveyType: string; status: string; from: Date | null; to: Date | null }) {
    this.searchQuery.set(filters.searchText);
    this.surveyType.set(filters.surveyType);
    this.surveyStatus.set(filters.status);
    this.surveyFrom.set(this.toIsoDate(filters.from));
    this.surveyTo.set(this.toIsoDate(filters.to));
    this.pageIndex.set(0);
  }

  private toIsoDate(value: Date | null): string | null {
    if (!value) return null;
    const month = `${value.getMonth() + 1}`.padStart(2, '0');
    const day = `${value.getDate()}`.padStart(2, '0');
    return `${value.getFullYear()}-${month}-${day}`;
  }

  setPage(index: number) {
    this.pageIndex.set(index);
  }

  setPageSize(items: number) {
    this.pageSize.set(items);
  }

  setSort(sort: string, direction: 'asc' | 'desc') {
    this.sortOn.set(sort);
    this.sortDirection.set(direction);
    this.pageIndex.set(0);
  }

  refreshList() {
    this.surveyUnitsResource.reload();
  }

  //   // ===========================
  //   // Detail Actions
  //   // ===========================
  setSurveyId(id: string | undefined) {
    if (this.surveyId() !== id) {
      this.surveyId.set(id);
    }
  }

  refreshDetail() {
    this.surveyUnitResource.reload();
  }

  private normalizeListItem(item: ISurveySearchResult): ISurveySearchResult {
    return {
      ...item,
      assignmentDate: new Date(item.assignmentDate),
    };
  }
  private normalizeItem(item: ISurveyDetail): ISurveyDetail {
    return {
      ...item,
      assignmentDate: new Date(item.assignmentDate),
      tentativeSubmissionDate: item.tentativeSubmissionDate
        ? new Date(item.tentativeSubmissionDate)
        : null,
      surveyAssigneds: (item.surveyAssigneds ?? []).map((member) => ({
        id: member.id,
        employeeId: member.employeeId,
        employeeName: member.employeeName,
        isLead: member.isLead,
      })),
    };
  }
}
