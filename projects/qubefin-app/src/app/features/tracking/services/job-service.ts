import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { ApiPaths } from 'qubefin-core';
import {
  AddTasksRequest,
  AddTasksMessage,
  CreateJobRequest,
  CreateJobResponse,
  JobActionMessage,
  ExtendJobRequest,
  Job,
  RemarksRequest,
  TransferJobRequest,
  EwsLookups,
  TaskEwsResponse,
} from '../models/job';

/** Writes for jobs and their tasks. Reads live in JobStore. */
@Injectable({ providedIn: 'root' })
export class JobService {
  private readonly http = inject(HttpClient);
  private readonly basePath = `${ApiPaths.TRACKING}/jobs`;

  create(req: CreateJobRequest) {
    return this.http.post<CreateJobResponse>(this.basePath, req);
  }

  transfer(jobId: string, req: TransferJobRequest) {
    return this.http.put<JobActionMessage>(`${this.basePath}/${jobId}/transfer`, req);
  }

  addTasks(jobId: string, req: AddTasksRequest) {
    return this.http.post<AddTasksMessage>(`${this.basePath}/${jobId}/tasks`, req);
  }

  cancelTask(jobId: string, taskId: string, req: RemarksRequest) {
    return this.http.put<JobActionMessage>(`${this.basePath}/${jobId}/tasks/${taskId}/cancel`, req);
  }

  /** Refuse a task the employee added from the mobile app. */
  rejectTask(jobId: string, taskId: string, req: RemarksRequest) {
    return this.http.put<JobActionMessage>(`${this.basePath}/${jobId}/tasks/${taskId}/reject`, req);
  }

  extend(jobId: string, req: ExtendJobRequest) {
    return this.http.put<JobActionMessage>(`${this.basePath}/${jobId}/extend`, req);
  }

  cancel(jobId: string, req: RemarksRequest) {
    return this.http.put<JobActionMessage>(`${this.basePath}/${jobId}/cancel`, req);
  }
  getEwsLookups() {
    return this.http.get<EwsLookups>(`${ApiPaths.TRACKING}/ews/lookups`);
  }

  getTaskEws(jobId: string, taskId: string) {
    return this.http.get<TaskEwsResponse>(`${this.basePath}/${jobId}/tasks/${taskId}/ews`);
  }
}
