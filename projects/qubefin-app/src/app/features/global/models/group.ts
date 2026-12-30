// Group Master (Member menu). The columns of Tbl_Group.

// Collection day: 1 = Monday ... 7 = Sunday (the server uses the same numbers).
export const GROUP_DAYS = [
  { value: 1, label: 'Monday' },
  { value: 2, label: 'Tuesday' },
  { value: 3, label: 'Wednesday' },
  { value: 4, label: 'Thursday' },
  { value: 5, label: 'Friday' },
  { value: 6, label: 'Saturday' },
  { value: 7, label: 'Sunday' },
];

export interface IGroupListItem {
  id: string;
  code: string;
  name: string;
  branchName: string | null;
  areaName: string | null;
  creditOfficerName: string | null;
  creditOfficerCode: string | null;
  collectionDay: number;
  collectionDayName: string;
  collectionTime: string;
  formationDate: string;
  status: string;
}

export interface IGroupDetail {
  id: string;
  code: string;
  surveyId: string | null;
  surveyAssignmentNo: string | null;
  branchId: string | null;
  branchName: string | null;
  designationId: string | null;
  creditOfficerName: string | null;
  name: string;
  collectionDay: number;
  collectionTime: string;
  biweeklyStartDate: string | null;
  formationDate: string;
  mobileNo: string;
  administrativeUnitId: string;
  areaName: string | null;
  pinCode: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  landMark: string | null;
  sittingPlace: string | null;
  policeStation: string | null;
  postOffice: string | null;
  status: string;
  verifiedByName: string | null;
  verifiedOn: string | null;
  verifiedRemarks: string | null;
  createdByName: string | null;
  createdOn: string;
  canEdit: boolean;
  canDecide: boolean;
}

// What the screen sends to add or update a group. Dates are 'yyyy-MM-dd', time is 'HH:mm:ss'.
export interface IGroupRequest {
  designationId: string;
  name: string;
  collectionDay: number;
  collectionTime: string;
  biweeklyStartDate: string | null;
  formationDate: string;
  mobileNo: string;
  administrativeUnitId: string;
  pinCode: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  landMark: string | null;
  sittingPlace: string | null;
  policeStation: string | null;
  postOffice: string | null;
}

export interface IGroupCreditOfficerOption {
  designationId: string;
  name: string;
}

export interface IGroupAddInfo {
  canAdd: boolean;
  isHead: boolean;
  branchId: string | null;
  branchName: string | null;
  creditOfficers: IGroupCreditOfficerOption[];
}

export interface IGroupDecisionRequest {
  decision: 'Approve' | 'Reject';
  comments: string | null;
}

// The members of a group (Phase 18). Only the Credit Officer who owns the group manages them.
export interface IGroupMemberItem {
  id: string;
  code: string | null;
  fullName: string;
  guardianName: string | null;
  mobileNo: string;
  maritalStatus: string | null;
  // "XXXX XXXX 1234"
  maskedAadhaarNo: string | null;
  signedFormUploaded: boolean;
}

// GET groups/{id}/members: every member. POST groups/{id}/members/search (IGroupMemberSearchParam): one page;
// totalRecords counts the matches across all pages.
// The shared SearchParam of the API. searchText: name, code, mobile or the last 4 Aadhaar digits.
// sortOn: name | code | createdOn (default). pageIndex from 0, pageSize 1-100.
export interface IGroupMemberSearchParam {
  searchText?: string | null;
  sortOn?: string;
  sortDirection?: 'asc' | 'desc' | '';
  pageIndex: number;
  pageSize: number;
}

export interface IGroupMembers {
  members: IGroupMemberItem[];
  totalRecords: number;
  canManage: boolean;
}

// The initial info of a member: the same as a borrower.
export interface IAddGroupMemberRequest {
  name: string;
  guardianName: string;
  mobileNo: string;
  maritalStatus: string | null;
}

// The signed Member Application Form of a member.
export interface IMemberApplicationForm {
  memberId: string;
  uploaded: boolean;
  fileName: string | null;
  fileUrl: string | null;
  uploadedOn: string | null;
  canUpload: boolean;
  // Made from a group (the signed form applies) / still locked because the signed form is not uploaded.
  required: boolean;
  locked: boolean;
}
