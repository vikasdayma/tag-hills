import { Queue, Worker, Job } from 'bullmq';
import { env } from '@/lib/config/env';

export interface BackgroundJobPayload {
  jobType: 'XLSX_IMPORT' | 'XLSX_EXPORT' | 'REPORT_GENERATION' | 'NOTIFICATION_SEND' | 'AUTOMATION_RUN';
  organizationId: string;
  userId?: string;
  data: Record<string, any>;
}

// BullMQ Queue Singleton
export const jobQueue = new Queue('business_os_jobs', {
  connection: {
    url: env.REDIS_URL,
  },
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 2000,
    },
    removeOnComplete: 100,
    removeOnFail: 500,
  },
});

export class QueueService {
  /**
   * Enqueues an asynchronous background job with exponential backoff
   */
  static async enqueueJob(payload: BackgroundJobPayload) {
    return await jobQueue.add(payload.jobType, payload);
  }
}
