-- Apply with psql using ON_ERROR_STOP. Concurrent index creation must run outside BEGIN/COMMIT.
CREATE INDEX CONCURRENTLY IF NOT EXISTS leads_workspace_created_idx
    ON public.leads (workspace_id, created_at DESC, id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS website_inquiries_created_idx
    ON public.website_inquiries (created_at DESC, id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS notifications_recipient_created_idx
    ON public.notifications (recipient_id, created_at DESC);
CREATE INDEX CONCURRENTLY IF NOT EXISTS payouts_workspace_due_idx
    ON public.payouts (workspace_id, due_date);
CREATE INDEX CONCURRENTLY IF NOT EXISTS payouts_employee_due_idx
    ON public.payouts (employee_id, due_date);
CREATE INDEX CONCURRENTLY IF NOT EXISTS service_pauses_open_workspace_idx
    ON public.service_pauses (workspace_id) WHERE resumed_at IS NULL;
CREATE INDEX CONCURRENTLY IF NOT EXISTS client_payments_workspace_month_idx
    ON public.client_payments (workspace_id, month_number);
CREATE INDEX CONCURRENTLY IF NOT EXISTS campaign_spends_campaign_recorded_idx
    ON public.campaign_spends (campaign_id, recorded_at);
CREATE INDEX CONCURRENTLY IF NOT EXISTS lead_stage_history_lead_idx
    ON public.lead_stage_history (lead_id);
