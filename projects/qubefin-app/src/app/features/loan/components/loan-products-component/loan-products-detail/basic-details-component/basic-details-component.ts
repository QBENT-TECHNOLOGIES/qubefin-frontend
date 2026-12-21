import { CommonModule } from '@angular/common';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import {
  form,
  FormField,
  maxLength,
  readonly,
  required,
  schema,
  Schema,
} from '@angular/forms/signals';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { LucideDynamicIcon } from '@lucide/angular';
import { AlertService, EMPTY_UUID } from 'qubefin-core';
import { catchError, of, tap } from 'rxjs';
import { OrganizationUnitLocation } from '../../../../../global/models/organization-unit';
import { OrganizationUnitService } from '../../../../../global/services/organization-unit-service';
import {
  HOLIDAY_ADJUSTMENT_OPTIONS,
  ILoanProductBasicInfo,
  ILoanType,
  LoanProductBasicInfo,
  REPAYMENT_FREQUENCY_OPTIONS,
} from '../../../../models/loan-products';
import { LoanProductService } from '../../../../services/loan-product-service';
import { LoanProductStore } from '../../../../stores/loan-product-store';

export interface BranchTreeNode {
  key: string;
  name: string;
  level: 'state' | 'district' | 'unit';
  typeName?: string;
  children: BranchTreeNode[];
  unitIds: string[];
}

const NO_DISTRICT_KEY = 'state:none';

@Component({
  selector: 'qfin-basic-details-component',
  imports: [
    CommonModule,
    FormField,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatSlideToggleModule,
    LucideDynamicIcon,
  ],
  templateUrl: './basic-details-component.html',
})
export class BasicDetailsComponent {
  productId = input<string>(EMPTY_UUID);
  loanTypes = input<ILoanType[]>([]);
  onSave = output<string>();
  onUpdate = output<void>();
  onCreateCategory = output<void>();

  readonly repaymentFrequencyOptions = REPAYMENT_FREQUENCY_OPTIONS;
  readonly holidayAdjustmentOptions = HOLIDAY_ADJUSTMENT_OPTIONS;
  private readonly loanProductService = inject(LoanProductService);
  private readonly loanProductStore = inject(LoanProductStore);
  private readonly orgUnitService = inject(OrganizationUnitService);
  private readonly alertService = inject(AlertService);

  readonly isEditMode = computed(() => !!this.productId() && this.productId() !== EMPTY_UUID);

  readonly orgUnits = signal<OrganizationUnitLocation[]>([]);
  readonly orgUnitsLoaded = signal(false);
  readonly selectedOrgUnitIds = signal<Set<string>>(new Set());
  readonly orgUnitSearch = signal('');
  readonly expandedNodes = signal<Set<string>>(new Set());

  readonly orgUnitTree = computed<BranchTreeNode[]>(() => {
    const term = this.orgUnitSearch().trim().toLowerCase();
    const matches = (value: string | null) => !!value && value.toLowerCase().includes(term);
    const units = this.orgUnits().filter(
      (ou) => !term || matches(ou.stateName) || matches(ou.districtName) || matches(ou.name),
    );

    const states = new Map<string, BranchTreeNode>();
    for (const ou of units) {
      const unitNode: BranchTreeNode = {
        key: `unit:${ou.id}`,
        name: ou.name,
        level: 'unit',
        typeName: ou.organizationUnitTypeName,
        children: [],
        unitIds: [ou.id],
      };

      if (!ou.districtId) {
        const noDistrict = this.getOrAddNode(states, NO_DISTRICT_KEY, 'No District', 'state');
        noDistrict.children.push(unitNode);
        noDistrict.unitIds.push(ou.id);
        continue;
      }

      const state = this.getOrAddNode(
        states,
        `state:${ou.stateId}`,
        ou.stateName ?? 'Unknown State',
        'state',
      );
      const districts = new Map(state.children.map((d) => [d.key, d]));
      const district = this.getOrAddNode(
        districts,
        `district:${ou.districtId}`,
        ou.districtName ?? '',
        'district',
      );
      if (!state.children.includes(district)) state.children.push(district);

      district.children.push(unitNode);
      district.unitIds.push(ou.id);
      state.unitIds.push(ou.id);
    }

    const tree = [...states.values()];
    const noDistrictIndex = tree.findIndex((x) => x.key === NO_DISTRICT_KEY);
    if (noDistrictIndex >= 0) tree.push(...tree.splice(noDistrictIndex, 1));
    return tree;
  });

  readonly visibleUnitIds = computed(() => this.orgUnitTree().flatMap((x) => x.unitIds));
  readonly isAllOrgUnitsSelected = computed(() => this.isNodeChecked(this.visibleUnitIds()));
  readonly isSomeOrgUnitsSelected = computed(() => this.isNodePartial(this.visibleUnitIds()));

  protected readonly basicModel = signal<ILoanProductBasicInfo>(new LoanProductBasicInfo());

  protected readonly basicSchema: Schema<ILoanProductBasicInfo> = schema((path) => {
    required(path.name, { message: 'Product Name is required.' });
    maxLength(path.name, 100, { message: 'Product Name cannot exceed 100 characters.' });
    required(path.alias, { message: 'Alias is required.' });
    maxLength(path.alias, 20, { message: 'Alias cannot exceed 20 characters.' });
    required(path.loanTypeId, { message: 'Category is required.' });
    required(path.repaymentFrequency, { message: 'Repayment Frequency is required.' });
    required(path.holidayAdjustmentType, { message: 'Holiday Adjustment Type is required.' });
    readonly(path.productCode, { when: () => true });
  });

  protected readonly basicForm = form(this.basicModel, this.basicSchema);

  private basicDataResource = rxResource({
    params: () => ({ id: this.productId() }),
    stream: ({ params }) => {
      if (params.id && params.id !== EMPTY_UUID) {
        return this.loanProductService.getBasicDetails(params.id).pipe(
          tap((resp) => {
            if (resp) {
              this.basicModel.set(new LoanProductBasicInfo(resp));
              this.selectedOrgUnitIds.set(new Set(resp.orgUnitIds ?? []));
            }
          }),
          catchError(() => of(null)),
        );
      } else {
        this.basicModel.set(new LoanProductBasicInfo());
        this.selectedOrgUnitIds.set(new Set());
        return of(null);
      }
    },
  });

  constructor() {
    this.orgUnitService.getAllByLocation().subscribe({
      next: (res) => {
        const list = res ?? [];
        const branchesOnly = list.filter(
          (ou) => ou.organizationUnitTypeName?.trim().toLowerCase() === 'branch',
        );
        this.orgUnits.set(branchesOnly.length > 0 ? branchesOnly : list);
        this.orgUnitsLoaded.set(true);
      },
      error: () => this.orgUnitsLoaded.set(true),
    });
  }

  private getOrAddNode(
    nodes: Map<string, BranchTreeNode>,
    key: string,
    name: string,
    level: BranchTreeNode['level'],
  ): BranchTreeNode {
    let node = nodes.get(key);
    if (!node) {
      node = { key, name, level, children: [], unitIds: [] };
      nodes.set(key, node);
    }
    return node;
  }

  isNodeChecked(unitIds: string[]): boolean {
    const selected = this.selectedOrgUnitIds();
    return unitIds.length > 0 && unitIds.every((id) => selected.has(id));
  }

  isNodePartial(unitIds: string[]): boolean {
    const selected = this.selectedOrgUnitIds();
    return !this.isNodeChecked(unitIds) && unitIds.some((id) => selected.has(id));
  }

  selectedCount(unitIds: string[]): number {
    const selected = this.selectedOrgUnitIds();
    return unitIds.filter((id) => selected.has(id)).length;
  }

  toggleUnits(unitIds: string[], checked: boolean) {
    this.selectedOrgUnitIds.update((current) => {
      const updated = new Set(current);
      unitIds.forEach((id) => (checked ? updated.add(id) : updated.delete(id)));
      return updated;
    });
  }

  isExpanded(key: string): boolean {
    return !!this.orgUnitSearch().trim() || this.expandedNodes().has(key);
  }

  toggleExpanded(key: string) {
    this.expandedNodes.update((current) => {
      const updated = new Set(current);
      if (!updated.delete(key)) updated.add(key);
      return updated;
    });
  }
  selectCategory(loanTypeId: string) {
    this.basicModel.update((state) => ({
      ...state,
      loanTypeId,
    }));
    this.basicForm.loanTypeId().markAsTouched();
  }

  triggerCreateCategory() {
    this.onCreateCategory.emit();
  }
  onSubmit() {
    this.basicForm().markAsTouched();
    if (!this.basicForm().valid()) {
      return;
    }

    const selectedUnitIds = [...this.selectedOrgUnitIds()];
    if (selectedUnitIds.length === 0) {
      this.alertService.warning('Validation Error', 'Please select at least one branch.');
      return;
    }

    const formVal = this.basicForm().value();
    const payload = {
      name: formVal.name.trim(),
      alias: formVal.alias.trim().toUpperCase(),
      loanTypeId: formVal.loanTypeId,
      repaymentFrequency: formVal.repaymentFrequency,
      holidayAdjustmentType: formVal.holidayAdjustmentType,
      isActive: formVal.isActive,
      orgUnitIds: selectedUnitIds,
    };

    if (!this.isEditMode()) {
      this.loanProductService.createLoanProduct(payload).subscribe({
        next: (resp: any) => {
          this.alertService.success('Success', resp.message).then(() => {
            this.loanProductStore.refreshList();
            this.onSave.emit(resp.id);
          });
        },
        error: () => {},
      });
    } else {
      this.loanProductService.updateBasicDetails(this.productId(), payload).subscribe({
        next: (resp: any) => {
          this.alertService.success('Success', resp).then(() => {
            this.loanProductStore.refreshList();
            this.onUpdate.emit();
          });
        },
        error: () => {},
      });
    }
  }
}
