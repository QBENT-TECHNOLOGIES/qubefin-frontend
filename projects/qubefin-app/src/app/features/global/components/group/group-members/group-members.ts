import { httpResource } from '@angular/common/http';
import { Component, computed, inject, input, signal } from '@angular/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { LucideDynamicIcon } from '@lucide/angular';
import { AlertService, ApiPaths, DocumentModalService } from 'qubefin-core';
import { firstValueFrom } from 'rxjs';
import { IGroupMembers } from '../../../models/group';
import { MARITAL_STATUSES } from '../../../models/mobilization';
import { GroupService } from '../../../services/group-service';

// The members of a group. Only the Credit Officer who owns the group adds a member (initial info),
// downloads the Member Application Form and uploads the signed form. The rest of the member's data is filled on the Member page.
@Component({
  selector: 'qfin-group-members',
  imports: [MatFormFieldModule, MatInputModule, MatSelectModule, LucideDynamicIcon],
  templateUrl: './group-members.html',
})
export class GroupMembers {
  private readonly service = inject(GroupService);
  private readonly alertService = inject(AlertService);
  private readonly documentModalService = inject(DocumentModalService);

  readonly groupId = input.required<string>();

  private readonly resource = httpResource<IGroupMembers>(() => `${ApiPaths.GLOBAL}/groups/${this.groupId()}/members`);
  readonly members = computed(() => this.resource.value()?.members ?? []);
  readonly canManage = computed(() => this.resource.value()?.canManage ?? false);
  readonly loading = computed(() => this.resource.isLoading());

  readonly maritalStatuses = MARITAL_STATUSES;

  // The Add Member form
  readonly adding = signal(false);
  readonly saving = signal(false);
  readonly busyMemberId = signal<string | null>(null);
  readonly name = signal('');
  readonly guardianName = signal('');
  readonly mobileNo = signal('');
  readonly maritalStatus = signal('');
  readonly submitted = signal(false);

  protected openAdd() {
    this.name.set('');
    this.guardianName.set('');
    this.mobileNo.set('');
    this.maritalStatus.set('');
    this.submitted.set(false);
    this.adding.set(true);
  }

  protected mobileInvalid(): boolean {
    return !/^[6-9]\d{9}$/.test(this.mobileNo().trim());
  }

  protected save() {
    this.submitted.set(true);
    if (!this.name().trim() || !this.guardianName().trim() || this.mobileInvalid()) return;
    this.saving.set(true);
    this.service
      .addMember(this.groupId(), {
        name: this.name().trim(),
        guardianName: this.guardianName().trim(),
        mobileNo: this.mobileNo().trim(),
        maritalStatus: this.maritalStatus() || null,
      })
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.adding.set(false);
          this.resource.reload();
          this.alertService.success('Success', 'Member added. Download the application form and upload the signed form.');
        },
        error: () => this.saving.set(false),
      });
  }

  protected async download(memberId: string, name: string) {
    this.busyMemberId.set(memberId);
    try {
      const file = await firstValueFrom(this.service.downloadApplicationForm(memberId));
      this.documentModalService.open({
        url: URL.createObjectURL(file),
        documentName: `member_application_${name}`,
        extension: 'pdf',
        downloadAccess: true,
      });
    } catch (error: any) {
      this.alertService.error('Failed', error?.error?.message ?? 'Unable to load the application form.');
    } finally {
      this.busyMemberId.set(null);
    }
  }

  protected upload(memberId: string, event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.busyMemberId.set(memberId);
    this.service.uploadSignedForm(memberId, file).subscribe({
      next: (resp: any) => {
        this.busyMemberId.set(null);
        this.resource.reload();
        this.alertService.success('Success', resp);
      },
      error: () => this.busyMemberId.set(null),
    });
  }
}
