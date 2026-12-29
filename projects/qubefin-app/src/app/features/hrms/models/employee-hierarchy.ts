export interface IEmployeeHierarchyMember {
  id: string;
  code?: string;
  name: string;
  organizationUnit?: string;
  designation?: string;
}

// Several members when a unit has no Incharge and more than one head (shared team head).
// No members and vacantUnit set when a unit or department has nobody to head it.
// department is the heading of a HOD's card and of the Operation Department card, which has no members of its own.
export interface IEmployeeHierarchyNode {
  members: IEmployeeHierarchyMember[];
  children: IEmployeeHierarchyNode[];
  vacantUnit?: string;
  department?: string;
}

// The employee's own team in one department; employees leaves out the HOD, name is empty without a department
export interface IEmployeeHierarchyDepartment {
  name?: string;
  hod?: IEmployeeHierarchyMember;
  employees: IEmployeeHierarchyMember[];
}

export interface IEmployeeHierarchy {
  employeeId: string;
  root: IEmployeeHierarchyNode;
  departments: IEmployeeHierarchyDepartment[];
}
