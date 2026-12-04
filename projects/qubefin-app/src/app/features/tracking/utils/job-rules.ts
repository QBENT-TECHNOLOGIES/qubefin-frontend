import { ADMIN_ROLES, AdminRole, FieldOfficer, OfficerRole, TrackingViewer, ViewerRole, isAdminRole, unitIdsOf } from '../models/field-officer';
import { JobStatus, JobTask, TaskTarget, TaskTargetKind, TaskType } from '../models/job';

/*
 * Business rules shared by the screens (to guide the user) and the mock backend (to enforce them).
 * The real backend must enforce the same rules; see docs/TRACKING_API_CONTRACT.md §3.
 */

/**
 * Place in the hierarchy; a smaller number is higher. Admin = Super Admin or Application Administrator
 * (equal access in tracking). BM and ABM (Assistant Branch Manager) share a rank: same operational functionality.
 */
export const ROLE_RANK: Record<ViewerRole, number> = {
  ...(Object.fromEntries(ADMIN_ROLES.map((r) => [r, 0])) as Record<AdminRole, number>),
  'Divisional Manager': 1,
  'Area Manager': 2,
  'Branch Manager': 3,
  'Assistant Branch Manager': 3,
  'Credit Officer': 4,
};

/** True when `role` is below `than` in the hierarchy. A role name tracking does not know is never below or above anyone. */
export function isBelow(role: ViewerRole, than: ViewerRole): boolean {
  const a = ROLE_RANK[role];
  const b = ROLE_RANK[than];
  return a !== undefined && b !== undefined && a > b;
}

/** Every branch in `branchIds` is inside the viewer's own branch / area / division (always true for Admin). */
export function inScope(viewer: Pick<TrackingViewer, 'role' | 'organizationUnitIds'>, branchIds: readonly string[]): boolean {
  return isAdminRole(viewer.role) || branchIds.every((b) => viewer.organizationUnitIds.includes(b));
}

/**
 * Who may get work from the viewer: anyone in a lower role whose branches all lie inside the viewer's scope.
 * An AM can give jobs to the BMs and COs of their own area, a DM to anyone in their division, an Admin to everyone.
 */
export function canAssignWorkTo(viewer: Pick<TrackingViewer, 'role' | 'organizationUnitIds'>, officer: FieldOfficer): boolean {
  return isBelow(officer.role, viewer.role) && inScope(viewer, unitIdsOf(officer));
}

/**
 * Exception to "same level = no authority" (product owner, Nov 2026): BM and ABM share a rank, but a **BM oversees the
 * ABM's jobs** in their branch: sees and monitors them and may update them (add tasks, extend, cancel / reject a task),
 * exactly like a manager above the assignee. It does not let a BM give an ABM work, nor transfer / cancel their jobs
 * (those still need the creator or someone above the creator). An ABM gets no such right over a BM's jobs.
 */
export function oversees(viewerRole: ViewerRole, assigneeRole: ViewerRole): boolean {
  return isBelow(assigneeRole, viewerRole) || (viewerRole === 'Branch Manager' && assigneeRole === 'Assistant Branch Manager');
}

/**
 * Who the viewer may monitor (jobs, Job Monitoring, Tracking History filters): everyone they may give work to, plus the
 * people whose jobs they oversee (a BM → the ABM of their branch).
 */
export function canMonitor(viewer: Pick<TrackingViewer, 'role' | 'organizationUnitIds'>, officer: FieldOfficer): boolean {
  return oversees(viewer.role, officer.role) && inScope(viewer, unitIdsOf(officer));
}

/** Roles whose jobs must stay inside their own branch. */
export const SINGLE_BRANCH_ROLES: readonly OfficerRole[] = ['Credit Officer', 'Assistant Branch Manager', 'Branch Manager'];

export const OPEN_JOB_STATUSES: readonly JobStatus[] = ['Assigned', 'InProgress', 'Delayed'];

export function isOpenJob(status: JobStatus): boolean {
  return OPEN_JOB_STATUSES.includes(status);
}

/**
 * Why `officer` cannot hold a job whose tasks are in `branchIds`, or null when they can.
 * CO / ABM / BM: every task must be in their own branch. AM / DM: every task must be in a branch they cover.
 */
export function jobBranchConflict(officer: FieldOfficer, branchIds: readonly string[], branchNames?: (id: string) => string): string | null {
  const name = (id: string) => branchNames?.(id) ?? 'another branch';
  if (SINGLE_BRANCH_ROLES.includes(officer.role)) {
    const other = branchIds.find((b) => b !== officer.organizationUnitId);
    return other ? `${officer.role} jobs must stay in ${officer.organizationUnitName}; this job has tasks in ${name(other)}.` : null;
  }
  const outside = branchIds.find((b) => !unitIdsOf(officer).includes(b));
  return outside ? `${name(outside)} is outside ${officer.name}'s ${officer.unitName}.` : null;
}

/**
 * Task types left out of the branch rule (`jobBranchConflict`). Employee Visit (Dec 2026, product owner): anyone may be
 * sent to tag the home of an employee of any branch, so those tasks never make a job "leave" the assignee's branch.
 */
export const BRANCH_FREE_TYPES: readonly TaskType[] = ['EmployeeVisit'];

/** Branches that count for the branch rule: those of the given tasks, minus branch-free types (Employee Visit). */
export function branchRuleIds(tasks: readonly { taskType: TaskType; target: Pick<TaskTarget, 'organizationUnitId'> }[]): string[] {
  return [...new Set(tasks.filter((t) => !BRANCH_FREE_TYPES.includes(t.taskType)).map((t) => t.target.organizationUnitId))];
}

/** The place a task type usually points at. */
export const DEFAULT_TARGET_KIND: Record<TaskType, TaskTargetKind> = {
  GroupVisit: 'GroupCentre',
  MemberVisit: 'Member',
  OdFollowUp: 'OdMember',
  LeadSourcing: 'Custom',
  Survey: 'Custom',
  EmployeeVisit: 'Employee',
};

/** Place kinds allowed per task type. */
export const TARGET_KINDS_FOR: Record<TaskType, TaskTargetKind[]> = {
  GroupVisit: ['GroupCentre'],
  MemberVisit: ['Member', 'OdMember'],
  OdFollowUp: ['OdMember'],
  LeadSourcing: ['Custom', 'GroupCentre'],
  Survey: ['Custom', 'GroupCentre', 'Branch'],
  EmployeeVisit: ['Employee'],
};

/**
 * The task type follows from the place that is picked. The first entry is the default; the others are
 * what the task can be switched to after it is added (an OD member can get a plain member visit,
 * a group can get a survey). A point on the map is lead sourcing or a survey.
 */
export const TYPES_FOR_KIND: Record<TaskTargetKind, TaskType[]> = {
  GroupCentre: ['GroupVisit', 'Survey', 'LeadSourcing'],
  Member: ['MemberVisit'],
  OdMember: ['OdFollowUp', 'MemberVisit'],
  Branch: ['Survey'],
  Custom: ['LeadSourcing', 'Survey'],
  Employee: ['EmployeeVisit'],
};

export function defaultTypeFor(kind: TaskTargetKind): TaskType {
  return TYPES_FOR_KIND[kind][0];
}

/** Place kinds shown in the task picker (one call to `geo-tags/points`). */
export const PICKER_KINDS = ['GroupCentre', 'Member', 'OdMember'] as const;
export type PickerKind = (typeof PICKER_KINDS)[number];

export const TARGET_KIND_LABEL: Record<TaskTargetKind, string> = {
  Member: 'Member home',
  OdMember: 'OD member home',
  GroupCentre: 'Group / centre',
  Branch: 'Branch',
  Custom: 'Point on map',
  Employee: 'Employee home',
};

/**
 * Place kinds whose geo-tag is verified from the mobile app: a group / centre, member or OD member whose location is not
 * verified shows a "Location Not Verified" badge. Since Dec 2026 that is a warning only: the place can still be put in a
 * job (with its unverified location), and so can one that is not geo-tagged at all (with no location).
 */
export const VERIFIED_LOCATION_KINDS: readonly TaskTargetKind[] = ['GroupCentre', 'Member', 'OdMember'];

export const LOCATION_NOT_VERIFIED = 'Location not verified';
export const NO_LOCATION = 'Not geo-tagged';

/** True when places of this kind have their location verified from the mobile app (badge when not verified). */
export function needsVerifiedLocation(kind: string): boolean {
  return (VERIFIED_LOCATION_KINDS as readonly string[]).includes(kind);
}

/** Key of "this task type at this place", used by the duplicate rule below. */
export function targetKey(type: TaskType, t: TaskTarget): string {
  const p = t.targetLocation;
  const where = t.originRefId ? `${t.kind}:${t.originRefId}` : p ? `pt:${p.lat.toFixed(4)},${p.lng.toFixed(4)}` : `name:${t.targetName}`;
  return `${type}|${where}`;
}

export function isPending(t: Pick<JobTask, 'status'>): boolean {
  return t.status === 'Pending';
}

/** Days two jobs are active ([start, end], yyyy-MM-dd) share at least one day. */
export function windowsOverlap(a: readonly [string, string], b: readonly [string, string]): boolean {
  return a[0] <= b[1] && b[0] <= a[1];
}

/** The same task type at the same place, pending in another open job. */
export interface PendingElsewhere {
  jobNo: string;
  assigneeId: string;
  assigneeName: string;
  /** Days that job is active (a delayed job stays active until today). */
  window: readonly [string, string];
}

/**
 * Duplicate rule (since Nov 2026; contract rule 3.2.3). A place may have the same task type pending in several
 * open jobs, so an AM can give the BM the same groups the COs already have:
 *  - the SAME person already has it pending in a job whose dates overlap → blocked (it would be double work);
 *    for an OD follow-up the dates do not matter: one person, one pending follow-up per OD member;
 *  - someone else has it pending → allowed, with a warning naming who.
 * Each task is done and completed separately by its own assignee.
 */
export function duplicateCheck(
  assigneeId: string | null,
  type: TaskType,
  window: readonly [string, string] | null,
  others: readonly PendingElsewhere[],
): { block: string | null; warn: string | null } {
  const overlapping = others.filter((o) => !window || windowsOverlap(window, o.window));
  const mine = assigneeId ? others.find((o) => o.assigneeId === assigneeId && (type === 'OdFollowUp' || overlapping.includes(o))) : undefined;
  if (mine) return { block: `already pending with ${mine.assigneeName} in ${mine.jobNo}`, warn: null };
  const rest = overlapping.filter((o) => o.assigneeId !== assigneeId);
  if (!rest.length) return { block: null, warn: null };
  const names = rest.slice(0, 2).map((o) => `${o.assigneeName} (${o.jobNo})`).join(', ');
  return { block: null, warn: `also pending with ${names}${rest.length > 2 ? ` +${rest.length - 2} more` : ''}` };
}
