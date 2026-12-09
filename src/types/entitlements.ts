export interface Entitlements {
  can_use_ai_assistant: boolean;
  can_generate_reports: boolean;
  max_team_seats: number;
  assistant_limit_monthly: number;
  assistant_cost_budget_usd_micros_monthly: number;
  report_limit_monthly: number;
  /** Bytes per file. Free / trial = 100 MB; paid = 2 GB (TEN-160 C8 / TEN-270). */
  max_upload_bytes?: number;
  plan_code: string;
}
