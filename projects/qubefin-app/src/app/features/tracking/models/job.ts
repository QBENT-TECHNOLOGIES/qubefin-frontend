import { OfficerRole } from './field-officer';
import { DpdRange } from '../utils/dpd';
import { GeoPoint, SortDirection } from './geo';

/*
 * A JOB is what gets assigned: a container with one "complete by" date.
 * TASKS live inside a job. A task has a place, no time of its own and no order: the employee does them in any
 * sequence before the job's date. Since Dec 2026 a task may have no location: a group, member or OD member that is
 * not geo-tagged yet can still get a task from the picker's list (never from the map).
 */

/**
 * Group Visit also covers the group / centre meeting (one type since Oct 2026).
 * Employee Visit (Dec 2026): go to an employee's home and geo-tag it; the employee is picked from
 * `POST geo-tags/employees/search`, and the target kind is `Employee` (as the backend sends it). Completing the visit
 * records the home's location (the task's `targetLocation` is filled in from the completion fix).
 */
export type TaskType =
  | 'GroupVisit'
  | 'MemberVisit'
  | 'OdFollowUp'
  | 'LeadSourcing'
  | 'Survey'
  | 'EmployeeVisit';

/** Every job has an assignee from the moment it is created (no "assign later" since Nov 2026). */
export type JobStatus = 'Assigned' | 'InProgress' | 'Completed' | 'Delayed' | 'Cancelled';

/**
 * Pending → Completed from the mobile app (visit, GPS photo, remarks).
 * Transferred = moved to another job; Rejected = a self-added task the job's creator refused.
 */
export type JobTaskStatus = 'Pending' | 'Completed' | 'Cancelled' | 'Transferred' | 'Rejected';

/** Assigned = put in the job by a manager; SelfAdded = added by the employee from the mobile app. */
export type TaskOrigin = 'Assigned' | 'SelfAdded';

export type TaskTargetKind =
  | 'Member'
  | 'OdMember'
  | 'GroupCentre'
  | 'Branch'
  | 'Custom'
  | 'Employee';

/** How urgent a task is. Set per task on the web (default Medium) and shown to the assignee on the mobile app. */
export type TaskPriority = 'VeryHigh' | 'High' | 'Medium' | 'Low';
export const TASK_PRIORITIES: readonly TaskPriority[] = ['VeryHigh', 'High', 'Medium', 'Low'];
export const DEFAULT_TASK_PRIORITY: TaskPriority = 'Medium';

/** Where a task is done (B2, inside `JobTask`; also sent in new tasks). Names as the API sends them. */
export interface TaskTarget {
  kind: TaskTargetKind;
  /** Id of the geo-tagged entity (group, member, OD member, branch); null for a point picked on the map. */
  originRefId: string | null;
  targetName: string;
  /**
   * The place's geo-tag. **null** when the group / member / OD member is not geo-tagged yet (client decision, Dec 2026):
   * such a task has no arrival / photo location check and is not drawn on maps. Always set for a point on the map
   * (`Custom`) and for a branch.
   */
  targetLocation: GeoPoint | null;
  /** Branch the place belongs to: CO / ABM / BM jobs may only hold tasks of their own branch. */
  organizationUnitId: string;
  branchName: string;
  /** Arrival and the completion photo must be within this distance of `targetLocation` (match radius); unused when it is null. */
  radiusMeters: number;
}

export interface TaskVerification {
  arrivalLocation: GeoPoint | null;
  arrivalDistanceMeters: number | null;
  completionLocation: GeoPoint | null;
  completionDistanceMeters: number | null;
  /** True when the completion photo was taken within `matchRadiusMeters` of the target; null when the task has no location. */
  locationMatched: boolean | null;
  photoUrl: string | null;
  photoTakenAt: string | null;
}

/** Outcome recorded on an OD follow-up visit. */
export interface OdVisitOutcome {
  memberAvailable: boolean;
  paid: boolean;
  amountCollected: number | null;
  /** Promise-to-pay date, required when the member did not pay. */
  ptpDate: string | null;
}

/** A task of a job (B2, `Job.tasks`); names as the API sends them. */
export interface JobTask {
  id: string;
  taskNo: string;
  jobId: string;
  taskType: TaskType;
  taskTitle: string;
  /** Instruction for the assignee (optional). */
  notes: string | null;
  priority: TaskPriority;
  /**
   * Someone who goes along on this task (optional), e.g. the BM going with a CO. For information only:
   * the task, its route and allowance stay with the job's assignee.
   */
  coOrdinatedBy: string | null;
  coOrdinatedByName: string | null;
  target: TaskTarget;
  status: JobTaskStatus;
  origin: TaskOrigin;
  addedByName: string;
  taskAddedOn: string;
  /** Server-stamped from the mobile app; never sent by the web. */
  arrivedOn: string | null;
  taskCompletedOn: string | null;
  completedByName: string | null;
  /** Employee's remarks entered when completing. */
  remarks: string | null;
  verification: TaskVerification | null;
  odOutcome: OdVisitOutcome | null;
  /** Completed after the job's complete-by date. */
  isLate: boolean;
  transferredToJobId: string | null;
  transferredToJobCode: string | null;
  /** Why it was cancelled / rejected. */
  taskCancelReason: string | null;
  /** The caller may reject this task (a pending self-added task, and the caller may update the job). Set by the server. */
  canReject: boolean;
}

/** A job in lists (B1, POST tracking-api/jobs/search); names as the API sends them. `Job` adds the detail. */
export interface JobSummary {
  id: string;
  jobCode: string;
  jobTitle: string;
  status: JobStatus;
  /** Required: a job always has an assignee. */
  assigneeId: string;
  assigneeName: string;
  assigneeRole: OfficerRole;
  /** Branch / area / division the job belongs to (the assignee's unit). */
  unitName: string;
  /** Branch ids its tasks are in. */
  organizationUnitIds: string[];
  branchNames: string[];
  createdByName: string;
  /** When the job was created (server time). */
  createdOn: string;
  /** yyyy-MM-dd; the job shows in lists from this day (contract: start from). */
  startDate: string | null;
  /** yyyy-MM-dd; every task should be done by the end of this day (contract: complete by). */
  endDate: string;
  taskCount: number;
  doneCount: number;
  /** Pending tasks still to do. */
  openCount: number;
  selfAddedCount: number;
  /** Task types in the job, for chips in lists. */
  types: TaskType[];
  /**
   * Tasks per type (pending + completed, same basis as `taskCount`), e.g. `{ GroupVisit: 3, OdFollowUp: 1 }`.
   * Optional: while absent, the list shows the type icons without numbers.
   */
  typeCounts?: Partial<Record<TaskType, number>>;
  /** The job this one was split from by a partial transfer (id / code); null otherwise. */
  transferJobRefId: string | null;
  transferJobRefCode: string | null;
}

/**
 * What the signed-in user may do with a job, computed by the server (rules in docs §3.3).
 * The assignee never gets any of these on the web: work cannot be delegated, and tasks are
 * added to one's own job from the mobile app only.
 */
export interface JobPermissions {
  /** Move the job, or its pending tasks, to someone else: its creator or anyone above the creator. */
  canTransfer: boolean;
  /** Cancel the whole job: its creator or anyone above the creator. */
  canCancel: boolean;
  /**
   * Add tasks, extend the date, cancel a task, reject a self-added task: the creator, anyone above the
   * creator, or a manager above the assignee in their scope (e.g. the BM of a CO who got a job from the AM).
   */
  canUpdate: boolean;
}

/** One job with its tasks (B2, GET tracking-api/jobs/{id}); names as the API sends them. */
export interface Job extends JobSummary {
  jobDescription: string | null;
  /** Id of the user who created the job. */
  createdBy: string;
  tasks: JobTask[];
  permissions: JobPermissions;
}

export type JobHistoryAction =
  | 'Created'
  | 'Transferred'
  | 'TasksTransferredOut'
  | 'TasksTransferredIn'
  | 'TasksAdded'
  | 'TaskSelfAdded'
  | 'TaskCompleted'
  | 'TaskCancelled'
  | 'TaskRejected'
  | 'DateExtended'
  | 'BecameDelayed'
  | 'Completed'
  | 'Cancelled';

/** Append-only audit trail of a job. */
/** One audit-trail entry (B3, GET tracking-api/jobs/{id}/history, newest first). */
export interface JobHistoryEntry {
  id: string;
  jobId: string;
  action: JobHistoryAction;
  performedByName: string;
  performedAt: string;
  fromAssigneeName: string | null;
  toAssigneeName: string | null;
  taskNos: string[];
  /** The other job in a partial transfer. */
  relatedJobId: string | null;
  relatedJobCode: string | null;
  /** DateExtended only: the end date (complete by) before and after (yyyy-MM-dd); null otherwise. */
  oldCompleteBy: string | null;
  newCompleteBy: string | null;
  remarks: string | null;
}

export interface JobSearchRequest {
  searchText: string | null;
  status: JobStatus | null;
  /** true = Assigned, InProgress and Delayed only (ignored when `status` is set). */
  openOnly?: boolean;
  assigneeId: string | null;
  /** Jobs with a task in this branch. */
  organizationUnitId: string | null;
  /** Includes jobs whose end date (complete by) falls in the range (yyyy-MM-dd, inclusive). */
  dueFrom: string | null;
  dueTo: string | null;
  /**
   * Jobs with at least one OD member task (OD follow-up, or a member visit to an OD member), pending or completed,
   * whose member's current days past due is in this range (`utils/dpd.ts`). null = any job.
   */
  dpdRange?: DpdRange | null;
  pageIndex: number;
  pageSize: number;
  sortOn: 'endDate' | 'createdOn' | 'assigneeName' | 'status';
  sortDirection: SortDirection;
}

export interface JobSummaryCounts {
  total: number;
  assigned: number;
  inProgress: number;
  delayed: number;
  completed: number;
}

export interface JobSearchResponse {
  jobs: JobSummary[];
  totalRecords: number;
  summary: JobSummaryCounts;
}

/** A task as entered on the web. */
/**
 * A new task in C1 (POST jobs) and C2 (POST jobs/{id}/tasks); names as the API takes them. The target is sent with the
 * API's fields (kind, originRefId, targetName, targetLocation, organizationUnitId) plus branchName / radiusMeters, which
 * the task picker keeps for display and the server ignores.
 */
export interface NewTaskInput {
  taskType: TaskType;
  taskTitle: string;
  /** Instruction (optional). */
  notes: string | null;
  /** Defaults to Medium when missing. */
  priority: TaskPriority;
  /** Optional companion, shown as "Accompanied by"; the server fills in the name. */
  coOrdinatedBy: string | null;
  target: TaskTarget;
}

/** C1, POST tracking-api/jobs; names as the API takes them. */
export interface CreateJobRequest {
  jobTitle: string;
  jobDescription: string | null;
  /** Required (400 when missing). */
  assigneeId: string;
  /** yyyy-MM-dd or null ("start from"). */
  startDate: string | null;
  /** yyyy-MM-dd ("complete by"). */
  endDate: string;
  tasks: NewTaskInput[];
}

/**
 * C3, PUT tracking-api/jobs/{id}/transfer. taskIds = null moves the whole job; a list moves only those tasks into a new
 * linked job.
 */
export interface TransferJobRequest {
  assigneeId: string;
  taskIds: string[] | null;
  remarks: string;
  /** For a partial transfer: the new job's complete-by date (defaults to the original's); null for a whole transfer. */
  endDate: string | null;
}

/**
 * C3–C7 response (transfer, extend, cancel job, cancel task, reject task): a plain message for the user, e.g.
 * "JOB-260006 transferred to Subrata Barman.", "JOB-260006 complete-by date extended from 14 Nov 2026 to 20 Nov 2026.",
 * "Task TSK-26039000004 cancelled.". A refused action answers 400 `{ message }` (e.g. "JOB-260006 is Cancelled and cannot
 * be cancelled."). The web shows the message and reloads the job.
 */
export type JobActionMessage = string;

/** C1 response (POST tracking-api/jobs): the new job's id and a message for the user, e.g. "Job JOB-260006 created for … with 1 task." */
export interface CreateJobResponse {
  jobId: string;
  message: string;
}

/**
 * C2 response (POST tracking-api/jobs/{id}/tasks): a plain message, e.g. "1 task added to JOB-260006. Note: Member Visit – … —
 * Also pending with … (JOB-260005)." When nothing can be added the API answers 400 with the reasons in `message`.
 */
export type AddTasksMessage = string;

/** C2, POST tracking-api/jobs/{id}/tasks. */
export interface AddTasksRequest {
  tasks: NewTaskInput[];
}

/** A task that was not added, with the reason (same person already has it, location not verified…). */
export interface SkippedTask {
  title: string;
  reason: string;
}

/** A task that was added, but the same place has the same task pending with someone else. For information only. */
export interface TaskWarning {
  title: string;
  reason: string;
}

export interface AddTasksResponse {
  job: Job;
  skipped: SkippedTask[];
  warnings: TaskWarning[];
}

/** C4, PUT tracking-api/jobs/{id}/extend: the new complete-by date. */
export interface ExtendJobRequest {
  endDate: string;
  remarks: string;
}

/** C5 cancel job, C6 cancel task, C7 reject a self-added task. */
export interface RemarksRequest {
  remarks: string;
}

/**
 * A task location (B4, GET tracking-api/jobs/task-points?organizationUnitId=&assigneeId=&pendingOnly=, all optional): the
 * monitoring overview map and the duplicate hints in the task picker. Names as the API sends them.
 */
export interface JobTaskPoint {
  jobId: string;
  jobCode: string;
  jobTitle: string;
  jobStatus: JobStatus;
  /** Job window, for the overlap rule: start date (or the creation day) to end date (complete by). yyyy-MM-dd. */
  jobStartDate: string;
  jobEndDate: string;
  assigneeId: string;
  assigneeName: string;
  taskId: string;
  taskNo: string;
  taskTitle: string;
  taskType: TaskType;
  priority: TaskPriority;
  status: JobTaskStatus;
  targetKind: TaskTargetKind;
  /** Geo-tagged entity id (null for a point on the map). */
  originRefId: string | null;
  /** Branch the task is in. */
  organizationUnitId: string;
  /** null for a task at a place that is not geo-tagged (Dec 2026): kept for the duplicate rule, skipped on maps. */
  targetLocation: GeoPoint | null;
  /** Completion photo taken outside the match radius. */
  locationMismatch: boolean;
}

export interface EwsKeyIndicator {
  id: string;
  name: string;
  score: number | null;
}

export interface EwsRiskCategory {
  name: string;
  keyIndicators: EwsKeyIndicator[];
}

export interface EwsLookups {
  riskCategories: EwsRiskCategory[];
  recommendations: EwsKeyIndicator[];
  followUpFrequencies: string[];
  borrowerConditions: string[];
}

export interface EwsBorrowerInfo {
  groupName: string | null;
  groupCode: string | null;
  borrowerId: string;
  borrowerName: string;
  borrowerCode: string | null;
  loanId: string;
  loanNo: string | null;
  dateOfDisbursement: string | null;
  loanAmount: number | null;
  loanOutstanding: number | null;
  overdueAmount: number | null;
  dpdDays: number | null;
  borrowerStatus: string | null;
  previousFollowUpDate: string | null;
}

export interface EwsOfficerInfo {
  id: string;
  code: string | null;
  name: string;
  designation: string | null;
}

export interface EwsSavedRecord {
  riskCategory: string | null;
  keyIndicatorId: string | null;
  keyIndicator: string | null;
  recommendationId: string | null;
  recommendation: string | null;
  followUpFrequency: string | null;
  escalationRequired: boolean | null;
  borrowerCondition: string | null;
  borrowerStatus: string | null;
  dpdDays: number | null;
  loanOutstanding: number | null;
  overdueAmount: number | null;
  previousFollowUpDate: string | null;
  score: number | null;
  visitDate: string | null;
  amountRecovered: number | null;
  nextFollowUpDate: string | null;
  comments: string | null;
  photoUrl: string | null;
  responsibleOfficer: EwsOfficerInfo | null;
}

export interface TaskEwsResponse {
  jobId: string;
  taskId: string;
  taskNo: string;
  status: string;
  targetName: string;
  targetLocation: GeoPoint | null;
  borrower: EwsBorrowerInfo | null;
  employee: EwsOfficerInfo | null;
  saved: EwsSavedRecord | null;
}
