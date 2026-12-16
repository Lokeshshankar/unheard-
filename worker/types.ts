export interface AssetsFetcher {
  fetch(input: Request | string, init?: RequestInit): Promise<Response>;
}

export interface WorkerEnv {
  GEMINI_API_KEY?: string;
  OWNER_NOTIFICATION_EMAIL?: string;
  CONTACT_FROM_EMAIL?: string;
  RESEND_API_KEY?: string;
  EXPECTED_RESPONSE_TIME?: string;
  CONTACT_RETENTION_DAYS?: string;
  ALLOWED_ORIGIN?: string;
  ASSETS?: AssetsFetcher;
}
