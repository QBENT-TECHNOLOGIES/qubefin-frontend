export interface IAttendanceHistory {
  id: string;
  attendanceDate: string;
  actualInTime: string | null;
  actualOutTime: string | null;
  workingHours: string | null;
  status: string | null;
}
export interface IAttendanceForOthersForm {
  employeeId: string;
  attendanceDate: Date | string | null;
  inTime: string;
  outTime: string;
}
