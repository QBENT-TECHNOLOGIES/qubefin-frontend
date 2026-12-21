/** One row of `GET group-transfers/groups` (Global.USP_GetGroupsForTransfer). */
export interface GroupForTransfer {
  id: string;
  code: string;
  name: string;
  esafCode: string | null;
  organizationUnitId: string;
  organizationUnitName: string;
  designationId: string;
  memberCount: number;
  formationDate: string | null;
  /** Null when the group is not geo-tagged. */
  latitude: number | null;
  longitude: number | null;
}

/** `POST group-transfers`. Branches from user-wise-branches, COs (employee ids) from branch-wise-credit-officers. */
export interface TransferGroupsRequest {
  fromOrganizationUnitId: string;
  fromCoId: string;
  toOrganizationUnitId: string;
  toCoId: string;
  /** "yyyy-MM-dd", today or earlier. */
  effectedFrom: string;
  remarks: string | null;
  groupIds: string[];
}

/** One row of `GET group-transfers/recent` and `GET group-transfers/{groupId}/history`. */
export interface GroupTransferRow {
  id: string;
  transferBatchId: string | null;
  groupId: string;
  groupCode: string;
  groupName: string;
  fromOrganizationUnitName: string | null;
  fromCoName: string | null;
  toOrganizationUnitName: string | null;
  toCoName: string | null;
  effectedFrom: string | null;
  /** Null = the group's current assignment. */
  effectedTo: string | null;
  remarks: string | null;
  transferredByName: string | null;
  transferredOn: string;
}
