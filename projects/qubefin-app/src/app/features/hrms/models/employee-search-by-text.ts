export interface EmployeeSearchByText {
  id: string;
  userId: string;
  employeeName: string;
  employeeCode?: string;
  designation?: string;
  hasSignaturePhoto: boolean;
}
