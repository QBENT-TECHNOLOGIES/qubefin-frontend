import { CommonModule } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { DateAdapter, provideNativeDateAdapter } from '@angular/material/core';
import { MatTooltipModule } from '@angular/material/tooltip';
import { LucideDynamicIcon } from '@lucide/angular';
import { EMPTY_UUID, RouteMeta } from 'qubefin-core';
import { APP_ICONS_MAP } from '../../../../lucide-icons';
import { SurveyStore } from '../../stores/survey-store';
import { SURVEY_STATUS_OPTIONS, SURVEY_TYPE_OPTIONS } from '../../models/survey';
import { SurveyUnitList } from '../../components/survey-unit/survey-unit-list/survey-unit-list';
import { ActivatedRoute } from '@angular/router';
import { Observable } from 'rxjs';
import { PageEvent } from '@angular/material/paginator';
import { Sort } from '@angular/material/sort';
import { SurveyUnitView } from '../../components/survey-unit/survey-unit-view/survey-unit-view';
import { SurveyUnitDetail } from '../../components/survey-unit/survey-unit-detail/survey-unit-detail';
import { BranchSurveyFormComponent } from '../../components/survey-unit/branch-survey-form/branch-survey-form';
import { GroupSurveyFormComponent } from '../../components/survey-unit/group-survey-form/group-survey-form';

@Component({
  selector: 'qfin-survey-unit',
  imports: [
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatDatepickerModule,
    FormsModule,
    MatIconModule,
    MatTooltipModule,
    LucideDynamicIcon,
    CommonModule,
    SurveyUnitList,
    SurveyUnitView,
    SurveyUnitDetail,
    BranchSurveyFormComponent,
    GroupSurveyFormComponent,
  ],
  templateUrl: './survey-unit.html',
  providers: [provideNativeDateAdapter()],
  styles: ``,
})
export class SurveyUnit {
  // ===========================
  // Constants
  // ===========================
  public readonly EMPTY_UUID = EMPTY_UUID;
  readonly iconMap = APP_ICONS_MAP;
  // ===========================
  // Dependency Injection
  // ===========================
  readonly surveyStore = inject(SurveyStore);
  private readonly dateAdapter = inject(DateAdapter<Date>);
  // ===========================
  // Component State
  // ===========================
  readonly isViewMode = signal<boolean>(true);
  readonly showFilterArea = signal<boolean>(false);
  readonly selectedsurveyStoreId = signal<string>(EMPTY_UUID);
  // The survey form opens on its own, without the list and the survey details.
  readonly isFormMode = signal<boolean>(false);
  readonly isFormViewOnly = signal<boolean>(true);
  // ===========================
  // Store Data
  // ===========================
  readonly surveys = this.surveyStore.surveyUnits;
  readonly hasSelectedsurveyStore = computed(
    () => this.selectedsurveyStoreId() !== EMPTY_UUID || !this.isViewMode(),
  );
  // ===========================
  // Search State
  // ===========================
  readonly searchText = signal<string>('');
  readonly typeFilter = signal<string>('');
  readonly statusFilter = signal<string>('');
  readonly fromDate = signal<Date | null>(null);
  readonly toDate = signal<Date | null>(null);
  readonly typeOptions = SURVEY_TYPE_OPTIONS;
  readonly statusOptions = SURVEY_STATUS_OPTIONS;

  constructor() {
    this.dateAdapter.setLocale('en-GB');
  }
  // ===========================
  // Panel Actions
  // ===========================
  protected onView(id: string) {
    this.selectedsurveyStoreId.set(id);
    this.isViewMode.set(true);
  }
  protected onEdit() {
    this.isViewMode.set(false);
  }
  protected onAdd() {
    this.isViewMode.set(false);
    this.selectedsurveyStoreId.set(EMPTY_UUID);
  }
  protected closePanel() {
    this.selectedsurveyStoreId.set(EMPTY_UUID);
    this.isViewMode.set(true);
    this.isFormMode.set(false);
  }
  // "View Form": everyone can read the form.
  protected onViewForm() {
    this.isFormViewOnly.set(true);
    this.isFormMode.set(true);
    this.isViewMode.set(false);
  }
  // "Complete": the Lead Surveyor fills in the form.
  protected onCompleteForm() {
    this.isFormViewOnly.set(false);
    this.isFormMode.set(true);
    this.isViewMode.set(false);
  }
  // Back from the form to the survey details.
  protected onBackFromForm() {
    this.isFormMode.set(false);
    this.isViewMode.set(true);
  }

  // ===========================
  // Filter Actions
  // ===========================
  protected toggleFilterArea() {
    this.showFilterArea.update((v) => !v);
  }
  protected applyFilters() {
    const from = this.fromDate();
    const to = this.toDate();
    if (from && to && from > to) {
      return;
    }
    this.surveyStore.setFilters({
      searchText: this.searchText(),
      surveyType: this.typeFilter(),
      status: this.statusFilter(),
      from,
      to,
    });
  }
  protected resetFilters() {
    this.searchText.set('');
    this.typeFilter.set('');
    this.statusFilter.set('');
    this.fromDate.set(null);
    this.toDate.set(null);
    this.applyFilters();
  }

  // ===========================
  // Table Actions
  // ===========================
  protected changePage(delta: number) {
    const current = this.surveyStore.pageIndex();
    const next = current + delta;
    if (next >= 0) {
      this.surveyStore.setPage(next);
    }
  }
  pageChanged(event: PageEvent) {
    this.surveyStore.setPage(event.pageIndex);
    this.surveyStore.setPageSize(event.pageSize);
  }
  onSortChanged(sort: Sort) {
    if (!sort.direction) {
      return;
    }

    this.surveyStore.setSort(sort.active, sort.direction as 'asc' | 'desc');
  }
  // ===========================
  // Form Events
  // ===========================
  protected onSurvey() {
    this.closePanel();
  }
}
