# Core Contract: 2-Transport Provider Interface (D-1A, D-10A)

```typescript
export type ProviderTransport = 'api' | 'executor_extension';

export interface ProviderCapability {
  reference_images_max: number;
  first_frame: boolean;
  last_frame: boolean;
  camera_motion_control: boolean;
  aspect_ratios: string[];
  durations_allowed: number[];
  supports_cancel: boolean;
  max_concurrency_per_account: number;
  honored_dsl_fields: string[];
  aspirational_dsl_fields: string[];
}

export interface ProviderProfile {
  provider_id: string;
  model_id: string;
  transport: ProviderTransport;
  capabilities: ProviderCapability;
  runtime_verified: boolean;
  compiler: string;
}

export interface JobSubmission {
  job_id: string;
  shot_id: string; // Canonical Shot ID
  prompt: string;
  reference_bundle: {
    first_frame_url?: string;
    last_frame_url?: string;
    images: Array<{
      role: string;
      url: string;
      element_id?: string;
    }>;
  };
  options: {
    aspect_ratio: string;
    duration_seconds: number;
  };
  x_provider?: Record<string, any>;
}

export interface ProviderStatusResult {
  job_id: string;
  status: 'submitting' | 'rendering' | 'done' | 'failed';
  video_url?: string;
  error?: {
    klass: 'rate_limited' | 'transient' | 'bad_args' | 'content_filtered' | 'infra' | 'unknown';
    message: string;
  };
}

export interface IProviderAdapter {
  readonly profile: ProviderProfile;
  compile(manifest: any, bundle: any): JobSubmission;
  submit(job: JobSubmission, accountContext?: any): Promise<{ external_job_id?: string; immediate_status: string }>;
  checkStatus(jobId: string, externalJobId?: string): Promise<ProviderStatusResult>;
  statusBatch(jobIds: string[]): Promise<ProviderStatusResult[]>;
  cancel(jobId: string, externalJobId?: string): Promise<boolean>;
}
```
