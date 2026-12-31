-- ScaleMint fresh-database schema baseline.
-- Generated from schema only; no application rows or secrets are included.
-- Run once against a new, empty PostgreSQL database after creating the scalemint_app role.

--
-- PostgreSQL database dump
--

\restrict L1r5umumWaREZFkUl19R4ZNwHo023fCCuIkX7cpll9yfJdGuaKv5oFyYgcWgFjh

-- Dumped from database version 18.6
-- Dumped by pg_dump version 18.6

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: public; Type: SCHEMA; Schema: -; Owner: -
--



--
-- Name: SCHEMA public; Type: COMMENT; Schema: -; Owner: -
--



SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: business_workspaces; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.business_workspaces (
    id uuid NOT NULL,
    business_name character varying(255) NOT NULL,
    contact_email character varying(255),
    contact_name character varying(255),
    contact_phone character varying(255),
    country character varying(255) NOT NULL,
    created_at timestamp(6) without time zone DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC'::text) NOT NULL,
    industry character varying(255),
    lifecycle_stage character varying(255) NOT NULL,
    source character varying(255),
    sales_closer_id uuid,
    monthly_fee numeric(38,2),
    paid_service_start_date date,
    trial_start_date date,
    webhook_key character varying(255),
    currency character varying(255) NOT NULL,
    time_zone character varying(80),
    CONSTRAINT business_workspaces_currency_check CHECK (((currency)::text = ANY (ARRAY[('USD'::character varying)::text, ('GBP'::character varying)::text, ('CAD'::character varying)::text, ('AUD'::character varying)::text, ('INR'::character varying)::text]))),
    CONSTRAINT business_workspaces_lifecycle_stage_check CHECK (((lifecycle_stage)::text = ANY ((ARRAY['SOURCED'::character varying, 'CONTACTED'::character varying, 'PROFILE_CREATED'::character varying, 'CALL_SCHEDULED'::character varying, 'CALL_COMPLETED'::character varying, 'TRIAL_AGREEMENT_SIGNED'::character varying, 'TRIAL_SETUP'::character varying, 'TRIAL_ACTIVE'::character varying, 'TRIAL_ENDED'::character varying, 'CONTRACT_SENT'::character varying, 'CONTRACT_SIGNED'::character varying, 'ACTIVE_CLIENT'::character varying, 'PAUSED'::character varying, 'CHURNED'::character varying, 'COMPLETED'::character varying, 'DECLINED'::character varying])::text[])))
);


--
-- Name: campaign_spends; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.campaign_spends (
    id uuid NOT NULL,
    amount numeric(38,2) NOT NULL,
    period_label character varying(255),
    recorded_at timestamp(6) without time zone,
    campaign_id uuid NOT NULL
);


--
-- Name: campaigns; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.campaigns (
    id uuid NOT NULL,
    created_at timestamp(6) without time zone,
    name character varying(255) NOT NULL,
    source character varying(255) NOT NULL,
    workspace_id uuid NOT NULL,
    CONSTRAINT campaigns_source_check CHECK (((source)::text = ANY ((ARRAY['META'::character varying, 'GOOGLE'::character varying, 'WEBSITE'::character varying])::text[])))
);


--
-- Name: chat_read_states; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.chat_read_states (
    id uuid NOT NULL,
    conversation_key character varying(100) NOT NULL,
    read_at timestamp(6) with time zone NOT NULL,
    user_id uuid NOT NULL
);


--
-- Name: checklist_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.checklist_items (
    id uuid NOT NULL,
    completed_at timestamp(6) without time zone,
    item_name character varying(255) NOT NULL,
    responsible_party character varying(255) NOT NULL,
    stage character varying(255) NOT NULL,
    status character varying(255),
    completed_by uuid,
    workspace_id uuid NOT NULL,
    description character varying(255),
    sort_order integer,
    step_type character varying(255),
    CONSTRAINT checklist_items_responsible_party_check CHECK (((responsible_party)::text = ANY ((ARRAY['ADMIN'::character varying, 'EMPLOYEE'::character varying, 'CLIENT'::character varying])::text[]))),
    CONSTRAINT checklist_items_stage_check CHECK (((stage)::text = ANY ((ARRAY['SOURCED'::character varying, 'CONTACTED'::character varying, 'PROFILE_CREATED'::character varying, 'CALL_SCHEDULED'::character varying, 'CALL_COMPLETED'::character varying, 'TRIAL_AGREEMENT_SIGNED'::character varying, 'TRIAL_SETUP'::character varying, 'TRIAL_ACTIVE'::character varying, 'TRIAL_ENDED'::character varying, 'CONTRACT_SENT'::character varying, 'CONTRACT_SIGNED'::character varying, 'ACTIVE_CLIENT'::character varying, 'PAUSED'::character varying, 'CHURNED'::character varying, 'COMPLETED'::character varying, 'DECLINED'::character varying])::text[]))),
    CONSTRAINT checklist_items_status_check CHECK (((status)::text = ANY ((ARRAY['PENDING'::character varying, 'DONE'::character varying])::text[]))),
    CONSTRAINT checklist_items_step_type_check CHECK (((step_type)::text = ANY (ARRAY['GENERIC'::text, 'CALL'::text, 'CONTRACT'::text, 'INTAKE_FORM'::text])))
);


--
-- Name: checklist_step_checks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.checklist_step_checks (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    checklist_item_id uuid NOT NULL,
    check_key character varying(80) NOT NULL,
    checked boolean DEFAULT false NOT NULL,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_by_user_id uuid
);


--
-- Name: client_intake_forms; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.client_intake_forms (
    id uuid NOT NULL,
    about_us_content text,
    address character varying(255),
    brand_colors character varying(255),
    business_hours character varying(255),
    cta_preference character varying(255),
    dba_name character varying(255),
    domain_access_notes text,
    domain_access_status character varying(255),
    domain_name character varying(255),
    email character varying(255),
    existing_site_url character varying(255),
    gbp_access_notes text,
    gbp_access_status character varying(255),
    gbp_category character varying(255),
    gbp_description text,
    gbp_existing_listing boolean NOT NULL,
    legal_business_name character varying(255),
    license_numbers character varying(255),
    logo_original_file_name character varying(255),
    logo_path character varying(255),
    media_folder_link character varying(255),
    phone character varying(255),
    service_area character varying(255),
    services_offered text,
    tagline character varying(255),
    testimonials text,
    workspace_id uuid NOT NULL,
    public_business_name text,
    time_zone text,
    languages text,
    approval_contact text,
    business_model text,
    public_address text,
    priority_service text,
    ideal_customer text,
    excluded_jobs text,
    capacity text,
    lead_examples text,
    buying_reasons text,
    booking_url text,
    site_preservation text,
    publication_restrictions text,
    maps_url text,
    verification_status text,
    holiday_hours text,
    listing_issues text,
    customer_questions text,
    search_console_url text,
    campaign_offer text,
    target_areas text,
    excluded_areas text,
    ad_budget text,
    lead_destination text,
    qualification_questions text,
    lead_recipient text,
    backup_recipient text,
    response_window text,
    qualified_definition text,
    booked_definition text,
    won_definition text,
    hosting_provider text,
    hosting_access_status text,
    meta_access_status text,
    search_console_access_status text,
    analytics_access_status text,
    sheet_access_status text,
    website_status text,
    google_status text,
    ads_status text,
    discovery_status text,
    business_status text,
    lead_test_status text,
    website_scope text,
    google_scope text,
    ads_scope text
);


--
-- Name: client_payment_status_history; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.client_payment_status_history (
    id uuid NOT NULL,
    changed_at timestamp(6) without time zone NOT NULL,
    from_status character varying(255) NOT NULL,
    reason character varying(500) NOT NULL,
    to_status character varying(255) NOT NULL,
    changed_by uuid,
    payment_id uuid NOT NULL,
    CONSTRAINT client_payment_status_history_from_status_check CHECK (((from_status)::text = ANY ((ARRAY['PENDING'::character varying, 'RECEIVED'::character varying])::text[]))),
    CONSTRAINT client_payment_status_history_to_status_check CHECK (((to_status)::text = ANY ((ARRAY['PENDING'::character varying, 'RECEIVED'::character varying])::text[])))
);


--
-- Name: client_payments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.client_payments (
    id uuid NOT NULL,
    amount numeric(38,2) NOT NULL,
    created_at timestamp(6) without time zone,
    due_date date NOT NULL,
    month_number integer NOT NULL,
    received_at timestamp(6) without time zone,
    status character varying(255) NOT NULL,
    workspace_id uuid NOT NULL,
    due_reminder_sent_at timestamp(6) without time zone,
    overdue_reminder_sent_at timestamp(6) without time zone,
    CONSTRAINT client_payments_status_check CHECK (((status)::text = ANY ((ARRAY['PENDING'::character varying, 'RECEIVED'::character varying])::text[])))
);


--
-- Name: client_team_invitations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.client_team_invitations (
    id uuid NOT NULL,
    workspace_id uuid NOT NULL,
    name character varying(120) NOT NULL,
    email character varying(254) NOT NULL,
    token_hash character varying(64) NOT NULL,
    status character varying(16) DEFAULT 'PENDING'::character varying NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    invited_by_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    accepted_at timestamp with time zone,
    CONSTRAINT chk_client_team_invitation_status CHECK (((status)::text = ANY ((ARRAY['PENDING'::character varying, 'ACCEPTED'::character varying, 'REVOKED'::character varying])::text[])))
);


--
-- Name: contracts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.contracts (
    id uuid NOT NULL,
    contract_type character varying(255) NOT NULL,
    document_url character varying(255),
    sent_at timestamp(6) without time zone,
    signed_at timestamp(6) without time zone,
    status character varying(255),
    workspace_id uuid NOT NULL,
    document_path character varying(255),
    original_file_name character varying(255),
    signed_by_name character varying(255),
    signed_ip character varying(255),
    checklist_item_id uuid,
    uploaded_by uuid,
    signed_document_path character varying(255),
    CONSTRAINT contracts_contract_type_check CHECK (((contract_type)::text = ANY ((ARRAY['TRIAL_AGREEMENT'::character varying, 'PARTNERSHIP_AGREEMENT'::character varying])::text[]))),
    CONSTRAINT contracts_status_check CHECK (((status)::text = ANY ((ARRAY['DRAFT'::character varying, 'READY'::character varying, 'SENT'::character varying, 'VIEWED'::character varying, 'SIGNED'::character varying, 'COMPLETED'::character varying, 'CANCELLED'::character varying, 'EXPIRED'::character varying])::text[])))
);


--
-- Name: employee_roles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.employee_roles (
    id uuid NOT NULL,
    code character varying(90) NOT NULL,
    created_at timestamp(6) without time zone,
    identity_role character varying(40) NOT NULL,
    name character varying(80) NOT NULL,
    system_role boolean NOT NULL,
    CONSTRAINT employee_roles_identity_role_check CHECK (((identity_role)::text = ANY ((ARRAY['ADMIN'::character varying, 'CLIENT'::character varying, 'SALES_CLOSER'::character varying, 'ACCOUNT_MANAGER'::character varying, 'MEDIA_BUYER'::character varying, 'DEVELOPER'::character varying, 'DESIGNER'::character varying, 'CUSTOM_EMPLOYEE'::character varying])::text[])))
);


--
-- Name: lead_contact_attempts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.lead_contact_attempts (
    id uuid NOT NULL,
    attempted_at timestamp(6) with time zone NOT NULL,
    method character varying(20) NOT NULL,
    note character varying(1000),
    outcome character varying(32) NOT NULL,
    created_by_id uuid,
    lead_id uuid NOT NULL,
    CONSTRAINT lead_contact_attempts_method_check CHECK (((method)::text = ANY ((ARRAY['CALL'::character varying, 'TEXT'::character varying, 'EMAIL'::character varying, 'OTHER'::character varying])::text[]))),
    CONSTRAINT lead_contact_attempts_outcome_check CHECK (((outcome)::text = ANY ((ARRAY['NO_ANSWER'::character varying, 'LEFT_VOICEMAIL'::character varying, 'CONNECTED'::character varying, 'REPLIED'::character varying, 'APPOINTMENT_BOOKED'::character varying, 'OTHER'::character varying])::text[])))
);


--
-- Name: lead_follow_ups; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.lead_follow_ups (
    id uuid NOT NULL,
    action character varying(200) NOT NULL,
    cancellation_reason character varying(200),
    cancelled_at timestamp(6) with time zone,
    completed_at timestamp(6) with time zone,
    completion_note character varying(1000),
    contact_method character varying(20),
    created_at timestamp(6) with time zone NOT NULL,
    due_at timestamp(6) with time zone NOT NULL,
    outcome character varying(32),
    reminder_sent_at timestamp(6) with time zone,
    status character varying(16) NOT NULL,
    assigned_to_id uuid,
    cancelled_by_id uuid,
    completed_by_id uuid,
    lead_id uuid NOT NULL,
    CONSTRAINT lead_follow_ups_contact_method_check CHECK (((contact_method)::text = ANY ((ARRAY['CALL'::character varying, 'TEXT'::character varying, 'EMAIL'::character varying, 'OTHER'::character varying])::text[]))),
    CONSTRAINT lead_follow_ups_outcome_check CHECK (((outcome)::text = ANY ((ARRAY['SPOKE_WITH_LEAD'::character varying, 'NO_ANSWER'::character varying, 'LEFT_VOICEMAIL'::character varying, 'MESSAGE_SENT'::character varying, 'REPLIED'::character varying, 'APPOINTMENT_BOOKED'::character varying, 'NO_FURTHER_FOLLOWUP'::character varying, 'OTHER'::character varying])::text[]))),
    CONSTRAINT lead_follow_ups_status_check CHECK (((status)::text = ANY ((ARRAY['OPEN'::character varying, 'COMPLETED'::character varying, 'CANCELLED'::character varying])::text[])))
);


--
-- Name: lead_intake_mappings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.lead_intake_mappings (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    source character varying(40) NOT NULL,
    field_mappings jsonb DEFAULT '{}'::jsonb NOT NULL,
    updated_by uuid,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: lead_sheet_connections; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.lead_sheet_connections (
    workspace_id uuid NOT NULL,
    spreadsheet_id character varying(128) NOT NULL,
    tab_name character varying(100) NOT NULL,
    next_row integer DEFAULT 2 NOT NULL,
    skipped_rows integer DEFAULT 0 NOT NULL,
    last_success timestamp with time zone,
    last_error character varying(255),
    last_attempt timestamp with time zone,
    last_imported integer DEFAULT 0 NOT NULL,
    total_imported bigint DEFAULT 0 NOT NULL,
    last_duplicates integer DEFAULT 0 NOT NULL,
    total_duplicates bigint DEFAULT 0 NOT NULL,
    last_skipped integer DEFAULT 0 NOT NULL,
    last_mapped_fields character varying[] DEFAULT '{}'::character varying[] NOT NULL,
    last_preserved_fields character varying[] DEFAULT '{}'::character varying[] NOT NULL
);


--
-- Name: lead_stage_history; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.lead_stage_history (
    id uuid NOT NULL,
    from_stage character varying(255) NOT NULL,
    to_stage character varying(255) NOT NULL,
    transitioned_at timestamp(6) without time zone NOT NULL,
    lead_id uuid NOT NULL,
    CONSTRAINT lead_stage_history_from_stage_check CHECK (((from_stage)::text = ANY ((ARRAY['NEW'::character varying, 'CONTACTED'::character varying, 'QUALIFIED'::character varying, 'APPOINTMENT'::character varying, 'QUOTE_SENT'::character varying, 'WON'::character varying, 'LOST'::character varying])::text[]))),
    CONSTRAINT lead_stage_history_to_stage_check CHECK (((to_stage)::text = ANY ((ARRAY['NEW'::character varying, 'CONTACTED'::character varying, 'QUALIFIED'::character varying, 'APPOINTMENT'::character varying, 'QUOTE_SENT'::character varying, 'WON'::character varying, 'LOST'::character varying])::text[])))
);


--
-- Name: leads; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.leads (
    id uuid NOT NULL,
    campaign_name character varying(255),
    consent_text text,
    consent_timestamp timestamp(6) without time zone,
    created_at timestamp(6) without time zone,
    email character varying(255),
    location character varying(255),
    name character varying(255) NOT NULL,
    notes text,
    phone character varying(255),
    service_line character varying(255),
    source character varying(255) NOT NULL,
    stage character varying(255),
    updated_at timestamp(6) without time zone,
    workspace_id uuid NOT NULL,
    notified_at timestamp(6) without time zone,
    currently_insured character varying(255),
    purchase_timeline character varying(255),
    quality_flag character varying(255),
    campaign_id uuid,
    first_contacted_at timestamp(6) without time zone,
    deal_value numeric(38,2),
    lost_reason character varying(255),
    external_lead_id character varying(255),
    source_submitted_at timestamp with time zone,
    owner_id uuid,
    labels character varying(255),
    follow_up_at timestamp(6) with time zone,
    next_action character varying(200),
    follow_up_reminder_sent_at timestamp(6) with time zone,
    custom_fields jsonb DEFAULT '{}'::jsonb NOT NULL,
    attribution jsonb DEFAULT '{}'::jsonb NOT NULL,
    CONSTRAINT leads_lost_reason_check CHECK (((lost_reason)::text = ANY ((ARRAY['PRICE'::character varying, 'ALREADY_INSURED'::character varying, 'UNRESPONSIVE'::character varying, 'BAD_TIMING'::character varying, 'NOT_INTERESTED'::character varying, 'DUPLICATE_OR_INVALID'::character varying, 'OTHER'::character varying])::text[]))),
    CONSTRAINT leads_quality_flag_check CHECK (((quality_flag)::text = ANY ((ARRAY['HIGH'::character varying, 'LOW'::character varying, 'NEEDS_REVIEW'::character varying, 'DUPLICATE'::character varying, 'INVALID_PHONE'::character varying])::text[]))),
    CONSTRAINT leads_source_check CHECK (((source)::text = ANY ((ARRAY['META'::character varying, 'GOOGLE'::character varying, 'WEBSITE'::character varying])::text[]))),
    CONSTRAINT leads_stage_check CHECK (((stage)::text = ANY ((ARRAY['NEW'::character varying, 'CONTACTED'::character varying, 'QUALIFIED'::character varying, 'APPOINTMENT'::character varying, 'QUOTE_SENT'::character varying, 'WON'::character varying, 'LOST'::character varying])::text[])))
);


--
-- Name: meeting_attendees; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.meeting_attendees (
    id uuid NOT NULL,
    meeting_id uuid NOT NULL,
    user_id uuid NOT NULL
);


--
-- Name: meeting_invitation_deliveries; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.meeting_invitation_deliveries (
    id uuid NOT NULL,
    meeting_id uuid NOT NULL,
    recipient_email character varying(254) NOT NULL,
    recipient_name character varying(160),
    action character varying(16) NOT NULL,
    sequence integer NOT NULL,
    status character varying(16) DEFAULT 'PENDING'::character varying NOT NULL,
    last_error character varying(1000),
    resend_email_id character varying(100),
    attempted_at timestamp with time zone,
    sent_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT meeting_invitation_deliveries_action_check CHECK (((action)::text = ANY ((ARRAY['REQUEST'::character varying, 'UPDATE'::character varying, 'CANCEL'::character varying])::text[]))),
    CONSTRAINT meeting_invitation_deliveries_status_check CHECK (((status)::text = ANY ((ARRAY['PENDING'::character varying, 'SENT'::character varying, 'FAILED'::character varying])::text[])))
);


--
-- Name: meetings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.meetings (
    id uuid NOT NULL,
    notes text,
    outcome character varying(255),
    scheduled_at timestamp(6) without time zone NOT NULL,
    status character varying(255),
    timezone character varying(255) NOT NULL,
    type character varying(255) NOT NULL,
    assigned_user_id uuid,
    workspace_id uuid NOT NULL,
    checklist_item_id uuid,
    meeting_link character varying(255),
    duration_minutes integer DEFAULT 60 NOT NULL,
    invitation_sequence integer DEFAULT 0 NOT NULL,
    last_invitation_action character varying(255) DEFAULT 'REQUEST'::character varying NOT NULL,
    CONSTRAINT chk_meeting_duration_minutes CHECK (((duration_minutes >= 15) AND (duration_minutes <= 240))),
    CONSTRAINT chk_meeting_invitation_action CHECK (((last_invitation_action)::text = ANY (ARRAY[('REQUEST'::character varying)::text, ('UPDATE'::character varying)::text, ('CANCEL'::character varying)::text]))),
    CONSTRAINT meetings_status_check CHECK (((status)::text = ANY ((ARRAY['SCHEDULED'::character varying, 'COMPLETED'::character varying, 'CANCELLED'::character varying, 'RESCHEDULED'::character varying, 'NO_SHOW'::character varying])::text[]))),
    CONSTRAINT meetings_type_check CHECK (((type)::text = ANY ((ARRAY['SALES_CALL'::character varying, 'ONBOARDING_CALL'::character varying, 'WEBSITE_REVIEW'::character varying, 'CAMPAIGN_REVIEW'::character varying, 'MONTHLY_REVIEW'::character varying, 'SUPPORT_CALL'::character varying])::text[])))
);


--
-- Name: notifications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notifications (
    id uuid NOT NULL,
    created_at timestamp(6) without time zone,
    link character varying(255),
    message character varying(255) NOT NULL,
    read boolean NOT NULL,
    recipient_id uuid NOT NULL,
    related_scheduled_at timestamp(6) without time zone,
    related_timezone character varying(255),
    meeting_id uuid,
    event_group_id uuid
);


--
-- Name: payouts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.payouts (
    id uuid NOT NULL,
    amount numeric(38,2) NOT NULL,
    created_at timestamp(6) without time zone,
    due_date date NOT NULL,
    paid_at timestamp(6) without time zone,
    role character varying(90) NOT NULL,
    service_month_number integer,
    status character varying(255) NOT NULL,
    employee_id uuid NOT NULL,
    workspace_id uuid NOT NULL,
    component character varying(255),
    currency character varying(255),
    role_name character varying(80),
    CONSTRAINT payouts_component_check CHECK (((component)::text = ANY ((ARRAY['CONFIGURED'::character varying, 'TRIAL_DECLINE'::character varying, 'MEDIA_BUYER_BASE'::character varying, 'MEDIA_BUYER_FIRST_MONTH_COMPENSATION'::character varying, 'MEDIA_BUYER_THIRD_MONTH_COMPENSATION'::character varying, 'MEDIA_BUYER_LATER_MONTH_SALARY'::character varying, 'SALES_CLOSER_COMMISSION'::character varying])::text[]))),
    CONSTRAINT payouts_currency_check CHECK (((currency)::text = ANY ((ARRAY['USD'::character varying, 'GBP'::character varying, 'CAD'::character varying, 'AUD'::character varying, 'INR'::character varying])::text[]))),
    CONSTRAINT payouts_role_check CHECK (((role)::text = ANY (ARRAY[('SALES_CLOSER'::character varying)::text, ('ACCOUNT_MANAGER'::character varying)::text, ('MEDIA_BUYER'::character varying)::text, ('DEVELOPER'::character varying)::text, ('DESIGNER'::character varying)::text]))),
    CONSTRAINT payouts_status_check CHECK (((status)::text = ANY ((ARRAY['PENDING'::character varying, 'PAID'::character varying])::text[])))
);


--
-- Name: private_chat_attachments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.private_chat_attachments (
    id uuid NOT NULL,
    created_at timestamp(6) with time zone NOT NULL,
    file_path character varying(1000) NOT NULL,
    media_type character varying(100) NOT NULL,
    original_file_name character varying(255) NOT NULL,
    size_bytes bigint NOT NULL,
    message_id uuid NOT NULL
);


--
-- Name: private_chat_messages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.private_chat_messages (
    id uuid NOT NULL,
    author_name character varying(255) NOT NULL,
    body character varying(5000) NOT NULL,
    created_at timestamp(6) with time zone NOT NULL,
    recipient_id uuid NOT NULL,
    sender_id uuid NOT NULL
);


--
-- Name: service_pauses; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.service_pauses (
    id uuid NOT NULL,
    created_at timestamp(6) without time zone,
    paused_at date NOT NULL,
    reason character varying(255),
    resumed_at date,
    workspace_id uuid NOT NULL,
    previous_lifecycle_stage character varying(255),
    CONSTRAINT service_pauses_previous_lifecycle_stage_check CHECK (((previous_lifecycle_stage)::text = ANY ((ARRAY['SOURCED'::character varying, 'CONTACTED'::character varying, 'PROFILE_CREATED'::character varying, 'CALL_SCHEDULED'::character varying, 'CALL_COMPLETED'::character varying, 'TRIAL_AGREEMENT_SIGNED'::character varying, 'TRIAL_SETUP'::character varying, 'TRIAL_ACTIVE'::character varying, 'TRIAL_ENDED'::character varying, 'CONTRACT_SENT'::character varying, 'CONTRACT_SIGNED'::character varying, 'ACTIVE_CLIENT'::character varying, 'PAUSED'::character varying, 'CHURNED'::character varying, 'COMPLETED'::character varying, 'DECLINED'::character varying])::text[])))
);


--
-- Name: trials; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.trials (
    id uuid NOT NULL,
    end_date date NOT NULL,
    gbp_status character varying(255),
    outcome character varying(255),
    start_date date NOT NULL,
    website_status character varying(255),
    workspace_id uuid NOT NULL,
    ends_at timestamp(6) with time zone,
    launch_evidence character varying(2000),
    started_at timestamp(6) with time zone,
    time_zone character varying(255),
    outcome_at timestamp(6) with time zone,
    one_day_reminder_sent_at timestamp(6) with time zone,
    three_day_reminder_sent_at timestamp(6) with time zone,
    CONSTRAINT trials_gbp_status_check CHECK (((gbp_status)::text = ANY ((ARRAY['NOT_STARTED'::character varying, 'IN_PROGRESS'::character varying, 'DONE'::character varying])::text[]))),
    CONSTRAINT trials_outcome_check CHECK (((outcome)::text = ANY ((ARRAY['CONVERTED'::character varying, 'DECLINED'::character varying, 'EXTENDED'::character varying])::text[]))),
    CONSTRAINT trials_website_status_check CHECK (((website_status)::text = ANY ((ARRAY['NOT_STARTED'::character varying, 'IN_PROGRESS'::character varying, 'DONE'::character varying])::text[])))
);


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
    id uuid NOT NULL,
    created_at timestamp(6) without time zone,
    email character varying(255) NOT NULL,
    password_hash character varying(255) NOT NULL,
    role character varying(255) NOT NULL,
    workspace_id uuid,
    name character varying(255),
    salary numeric(38,2),
    currency character varying(3),
    time_zone character varying(80),
    employee_role_id uuid,
    enabled boolean DEFAULT true NOT NULL,
    credentials_changed_at timestamp(6) with time zone,
    CONSTRAINT users_role_check CHECK (((role)::text = ANY ((ARRAY['ADMIN'::character varying, 'CLIENT'::character varying, 'CLIENT_TEAM_MEMBER'::character varying, 'SALES_CLOSER'::character varying, 'ACCOUNT_MANAGER'::character varying, 'MEDIA_BUYER'::character varying, 'DEVELOPER'::character varying, 'DESIGNER'::character varying, 'CUSTOM_EMPLOYEE'::character varying])::text[])))
);


--
-- Name: website_inquiries; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.website_inquiries (
    id uuid NOT NULL,
    name character varying(100) NOT NULL,
    email character varying(254) NOT NULL,
    business character varying(150) NOT NULL,
    phone character varying(40),
    service character varying(40) NOT NULL,
    message character varying(2000),
    created_at timestamp with time zone NOT NULL
);


--
-- Name: workspace_assignments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.workspace_assignments (
    id uuid NOT NULL,
    assigned_at timestamp(6) without time zone,
    role character varying(90) NOT NULL,
    employee_id uuid NOT NULL,
    workspace_id uuid NOT NULL,
    payout_frequency character varying(255),
    payout_rate numeric(38,2),
    payout_type character varying(255),
    role_name character varying(80),
    CONSTRAINT workspace_assignments_payout_frequency_check CHECK (((payout_frequency)::text = ANY ((ARRAY['ONE_TIME'::character varying, 'MONTHLY'::character varying])::text[]))),
    CONSTRAINT workspace_assignments_payout_type_check CHECK (((payout_type)::text = ANY ((ARRAY['FLAT'::character varying, 'PERCENTAGE'::character varying])::text[]))),
    CONSTRAINT workspace_assignments_role_check CHECK (((role)::text = ANY (ARRAY[('SALES_CLOSER'::character varying)::text, ('ACCOUNT_MANAGER'::character varying)::text, ('MEDIA_BUYER'::character varying)::text, ('DEVELOPER'::character varying)::text, ('DESIGNER'::character varying)::text])))
);


--
-- Name: workspace_chat_attachments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.workspace_chat_attachments (
    id uuid NOT NULL,
    created_at timestamp(6) with time zone NOT NULL,
    file_path character varying(2048) NOT NULL,
    media_type character varying(32) NOT NULL,
    original_file_name character varying(255) NOT NULL,
    size_bytes bigint NOT NULL,
    message_id uuid NOT NULL
);


--
-- Name: workspace_chat_mentions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.workspace_chat_mentions (
    message_id uuid NOT NULL,
    mentioned_user_id uuid NOT NULL
);


--
-- Name: workspace_chat_messages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.workspace_chat_messages (
    id uuid NOT NULL,
    author_id uuid NOT NULL,
    author_name character varying(255) NOT NULL,
    body character varying(5000) NOT NULL,
    created_at timestamp(6) with time zone NOT NULL,
    workspace_id uuid NOT NULL,
    direct_recipient_id uuid
);


--
-- Name: workspace_lifecycle_history; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.workspace_lifecycle_history (
    id uuid NOT NULL,
    event character varying(100) NOT NULL,
    occurred_at timestamp(6) with time zone NOT NULL,
    stage character varying(255) NOT NULL,
    workspace_id uuid NOT NULL,
    CONSTRAINT workspace_lifecycle_history_stage_check CHECK (((stage)::text = ANY ((ARRAY['SOURCED'::character varying, 'CONTACTED'::character varying, 'PROFILE_CREATED'::character varying, 'CALL_SCHEDULED'::character varying, 'CALL_COMPLETED'::character varying, 'TRIAL_AGREEMENT_SIGNED'::character varying, 'TRIAL_SETUP'::character varying, 'TRIAL_ACTIVE'::character varying, 'TRIAL_ENDED'::character varying, 'CONTRACT_SENT'::character varying, 'CONTRACT_SIGNED'::character varying, 'ACTIVE_CLIENT'::character varying, 'PAUSED'::character varying, 'CHURNED'::character varying, 'COMPLETED'::character varying, 'DECLINED'::character varying])::text[])))
);


--
-- Name: business_workspaces business_workspaces_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.business_workspaces
    ADD CONSTRAINT business_workspaces_pkey PRIMARY KEY (id);


--
-- Name: campaign_spends campaign_spends_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.campaign_spends
    ADD CONSTRAINT campaign_spends_pkey PRIMARY KEY (id);


--
-- Name: campaigns campaigns_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.campaigns
    ADD CONSTRAINT campaigns_pkey PRIMARY KEY (id);


--
-- Name: chat_read_states chat_read_states_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chat_read_states
    ADD CONSTRAINT chat_read_states_pkey PRIMARY KEY (id);


--
-- Name: checklist_items checklist_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.checklist_items
    ADD CONSTRAINT checklist_items_pkey PRIMARY KEY (id);


--
-- Name: checklist_step_checks checklist_step_checks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.checklist_step_checks
    ADD CONSTRAINT checklist_step_checks_pkey PRIMARY KEY (id);


--
-- Name: client_intake_forms client_intake_forms_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.client_intake_forms
    ADD CONSTRAINT client_intake_forms_pkey PRIMARY KEY (id);


--
-- Name: client_payment_status_history client_payment_status_history_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.client_payment_status_history
    ADD CONSTRAINT client_payment_status_history_pkey PRIMARY KEY (id);


--
-- Name: client_payments client_payments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.client_payments
    ADD CONSTRAINT client_payments_pkey PRIMARY KEY (id);


--
-- Name: client_team_invitations client_team_invitations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.client_team_invitations
    ADD CONSTRAINT client_team_invitations_pkey PRIMARY KEY (id);


--
-- Name: client_team_invitations client_team_invitations_token_hash_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.client_team_invitations
    ADD CONSTRAINT client_team_invitations_token_hash_key UNIQUE (token_hash);


--
-- Name: contracts contracts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.contracts
    ADD CONSTRAINT contracts_pkey PRIMARY KEY (id);


--
-- Name: employee_roles employee_roles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.employee_roles
    ADD CONSTRAINT employee_roles_pkey PRIMARY KEY (id);


--
-- Name: lead_contact_attempts lead_contact_attempts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lead_contact_attempts
    ADD CONSTRAINT lead_contact_attempts_pkey PRIMARY KEY (id);


--
-- Name: lead_follow_ups lead_follow_ups_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lead_follow_ups
    ADD CONSTRAINT lead_follow_ups_pkey PRIMARY KEY (id);


--
-- Name: lead_intake_mappings lead_intake_mappings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lead_intake_mappings
    ADD CONSTRAINT lead_intake_mappings_pkey PRIMARY KEY (id);


--
-- Name: lead_sheet_connections lead_sheet_connections_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lead_sheet_connections
    ADD CONSTRAINT lead_sheet_connections_pkey PRIMARY KEY (workspace_id);


--
-- Name: lead_stage_history lead_stage_history_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lead_stage_history
    ADD CONSTRAINT lead_stage_history_pkey PRIMARY KEY (id);


--
-- Name: leads leads_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.leads
    ADD CONSTRAINT leads_pkey PRIMARY KEY (id);


--
-- Name: meeting_attendees meeting_attendees_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_attendees
    ADD CONSTRAINT meeting_attendees_pkey PRIMARY KEY (id);


--
-- Name: meeting_invitation_deliveries meeting_invitation_deliveries_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_invitation_deliveries
    ADD CONSTRAINT meeting_invitation_deliveries_pkey PRIMARY KEY (id);


--
-- Name: meetings meetings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meetings
    ADD CONSTRAINT meetings_pkey PRIMARY KEY (id);


--
-- Name: notifications notifications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_pkey PRIMARY KEY (id);


--
-- Name: payouts payouts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payouts
    ADD CONSTRAINT payouts_pkey PRIMARY KEY (id);


--
-- Name: private_chat_attachments private_chat_attachments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.private_chat_attachments
    ADD CONSTRAINT private_chat_attachments_pkey PRIMARY KEY (id);


--
-- Name: private_chat_messages private_chat_messages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.private_chat_messages
    ADD CONSTRAINT private_chat_messages_pkey PRIMARY KEY (id);


--
-- Name: service_pauses service_pauses_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.service_pauses
    ADD CONSTRAINT service_pauses_pkey PRIMARY KEY (id);


--
-- Name: trials trials_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trials
    ADD CONSTRAINT trials_pkey PRIMARY KEY (id);


--
-- Name: client_intake_forms uk519w1xx73ad1ff8wsone99hky; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.client_intake_forms
    ADD CONSTRAINT uk519w1xx73ad1ff8wsone99hky UNIQUE (workspace_id);


--
-- Name: users uk6dotkott2kjsp8vw4d0m25fb7; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT uk6dotkott2kjsp8vw4d0m25fb7 UNIQUE (email);


--
-- Name: business_workspaces uk715nd98qhcypybv6cos9v8u7s; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.business_workspaces
    ADD CONSTRAINT uk715nd98qhcypybv6cos9v8u7s UNIQUE (webhook_key);


--
-- Name: chat_read_states uk_chat_read_state_user_conversation; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chat_read_states
    ADD CONSTRAINT uk_chat_read_state_user_conversation UNIQUE (user_id, conversation_key);


--
-- Name: trials ukgrth3m67gbicuoi7g5ydadhh9; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trials
    ADD CONSTRAINT ukgrth3m67gbicuoi7g5ydadhh9 UNIQUE (workspace_id);


--
-- Name: employee_roles ukqiysc9d294sm4jf8amj2y1oow; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.employee_roles
    ADD CONSTRAINT ukqiysc9d294sm4jf8amj2y1oow UNIQUE (code);


--
-- Name: checklist_step_checks uq_checklist_step_check_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.checklist_step_checks
    ADD CONSTRAINT uq_checklist_step_check_key UNIQUE (checklist_item_id, check_key);


--
-- Name: lead_intake_mappings uq_lead_intake_mapping_workspace_source; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lead_intake_mappings
    ADD CONSTRAINT uq_lead_intake_mapping_workspace_source UNIQUE (workspace_id, source);


--
-- Name: meeting_invitation_deliveries uq_meeting_invitation_delivery; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_invitation_deliveries
    ADD CONSTRAINT uq_meeting_invitation_delivery UNIQUE (meeting_id, recipient_email, sequence);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: website_inquiries website_inquiries_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.website_inquiries
    ADD CONSTRAINT website_inquiries_pkey PRIMARY KEY (id);


--
-- Name: workspace_assignments workspace_assignments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workspace_assignments
    ADD CONSTRAINT workspace_assignments_pkey PRIMARY KEY (id);


--
-- Name: workspace_chat_attachments workspace_chat_attachments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workspace_chat_attachments
    ADD CONSTRAINT workspace_chat_attachments_pkey PRIMARY KEY (id);


--
-- Name: workspace_chat_mentions workspace_chat_mentions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workspace_chat_mentions
    ADD CONSTRAINT workspace_chat_mentions_pkey PRIMARY KEY (message_id, mentioned_user_id);


--
-- Name: workspace_chat_messages workspace_chat_messages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workspace_chat_messages
    ADD CONSTRAINT workspace_chat_messages_pkey PRIMARY KEY (id);


--
-- Name: workspace_lifecycle_history workspace_lifecycle_history_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workspace_lifecycle_history
    ADD CONSTRAINT workspace_lifecycle_history_pkey PRIMARY KEY (id);


--
-- Name: campaign_spends_campaign_recorded_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX campaign_spends_campaign_recorded_idx ON public.campaign_spends USING btree (campaign_id, recorded_at);


--
-- Name: client_payments_workspace_month_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX client_payments_workspace_month_idx ON public.client_payments USING btree (workspace_id, month_number);


--
-- Name: idx_checklist_step_checks_item; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_checklist_step_checks_item ON public.checklist_step_checks USING btree (checklist_item_id);


--
-- Name: idx_client_team_invite_workspace; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_client_team_invite_workspace ON public.client_team_invitations USING btree (workspace_id, status, expires_at);


--
-- Name: idx_lead_contact_attempt_timeline; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_lead_contact_attempt_timeline ON public.lead_contact_attempts USING btree (lead_id, attempted_at);


--
-- Name: idx_lead_follow_up_due; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_lead_follow_up_due ON public.lead_follow_ups USING btree (status, due_at, reminder_sent_at);


--
-- Name: idx_lead_follow_up_timeline; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_lead_follow_up_timeline ON public.lead_follow_ups USING btree (lead_id, created_at);


--
-- Name: idx_lead_stage_history_timeline; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_lead_stage_history_timeline ON public.lead_stage_history USING btree (lead_id, transitioned_at DESC, id);


--
-- Name: idx_leads_follow_up_due; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_leads_follow_up_due ON public.leads USING btree (follow_up_at) WHERE ((follow_up_at IS NOT NULL) AND (follow_up_reminder_sent_at IS NULL));


--
-- Name: idx_meeting_invite_latest; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_meeting_invite_latest ON public.meeting_invitation_deliveries USING btree (meeting_id, sequence, status);


--
-- Name: idx_private_chat_pair_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_private_chat_pair_created ON public.private_chat_messages USING btree (sender_id, recipient_id, created_at);


--
-- Name: idx_workspace_chat_messages_workspace_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_workspace_chat_messages_workspace_created ON public.workspace_chat_messages USING btree (workspace_id, created_at);


--
-- Name: lead_stage_history_lead_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX lead_stage_history_lead_idx ON public.lead_stage_history USING btree (lead_id);


--
-- Name: leads_workspace_created_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX leads_workspace_created_idx ON public.leads USING btree (workspace_id, created_at DESC, id);


--
-- Name: notifications_recipient_created_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX notifications_recipient_created_idx ON public.notifications USING btree (recipient_id, created_at DESC);


--
-- Name: payouts_employee_due_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX payouts_employee_due_idx ON public.payouts USING btree (employee_id, due_date);


--
-- Name: payouts_workspace_due_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX payouts_workspace_due_idx ON public.payouts USING btree (workspace_id, due_date);


--
-- Name: service_pauses_open_workspace_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX service_pauses_open_workspace_idx ON public.service_pauses USING btree (workspace_id) WHERE (resumed_at IS NULL);


--
-- Name: uq_leads_external_source; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_leads_external_source ON public.leads USING btree (workspace_id, source, external_lead_id);


--
-- Name: website_inquiries_created_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX website_inquiries_created_idx ON public.website_inquiries USING btree (created_at DESC, id);


--
-- Name: checklist_step_checks checklist_step_checks_checklist_item_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.checklist_step_checks
    ADD CONSTRAINT checklist_step_checks_checklist_item_id_fkey FOREIGN KEY (checklist_item_id) REFERENCES public.checklist_items(id) ON DELETE CASCADE;


--
-- Name: checklist_step_checks checklist_step_checks_updated_by_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.checklist_step_checks
    ADD CONSTRAINT checklist_step_checks_updated_by_user_id_fkey FOREIGN KEY (updated_by_user_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: client_team_invitations client_team_invitations_invited_by_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.client_team_invitations
    ADD CONSTRAINT client_team_invitations_invited_by_id_fkey FOREIGN KEY (invited_by_id) REFERENCES public.users(id);


--
-- Name: client_team_invitations client_team_invitations_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.client_team_invitations
    ADD CONSTRAINT client_team_invitations_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.business_workspaces(id) ON DELETE CASCADE;


--
-- Name: contracts fk2ktkk18my142d4c8jx88sbfr9; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.contracts
    ADD CONSTRAINT fk2ktkk18my142d4c8jx88sbfr9 FOREIGN KEY (uploaded_by) REFERENCES public.users(id);


--
-- Name: meeting_attendees fk2ok8604933c4xrov05cgtwh0t; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_attendees
    ADD CONSTRAINT fk2ok8604933c4xrov05cgtwh0t FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: workspace_chat_mentions fk3voxf7sqyfhvj9jshm65qnchb; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workspace_chat_mentions
    ADD CONSTRAINT fk3voxf7sqyfhvj9jshm65qnchb FOREIGN KEY (message_id) REFERENCES public.workspace_chat_messages(id);


--
-- Name: checklist_items fk61qu1wqs9k0xolciraxwhj4q1; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.checklist_items
    ADD CONSTRAINT fk61qu1wqs9k0xolciraxwhj4q1 FOREIGN KEY (completed_by) REFERENCES public.users(id);


--
-- Name: users fk6dfil9qlmx9cgv42y1ilj9rij; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT fk6dfil9qlmx9cgv42y1ilj9rij FOREIGN KEY (workspace_id) REFERENCES public.business_workspaces(id);


--
-- Name: client_payment_status_history fk7isl74jtoxvtg58bs5ay813oa; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.client_payment_status_history
    ADD CONSTRAINT fk7isl74jtoxvtg58bs5ay813oa FOREIGN KEY (changed_by) REFERENCES public.users(id);


--
-- Name: client_payment_status_history fk8h3hk44ac960kfkas7npku0gx; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.client_payment_status_history
    ADD CONSTRAINT fk8h3hk44ac960kfkas7npku0gx FOREIGN KEY (payment_id) REFERENCES public.client_payments(id);


--
-- Name: lead_contact_attempts fk8k1g3rsjbpji24cl6ksea1n47; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lead_contact_attempts
    ADD CONSTRAINT fk8k1g3rsjbpji24cl6ksea1n47 FOREIGN KEY (lead_id) REFERENCES public.leads(id);


--
-- Name: lead_contact_attempts fk_lead_attempt_user; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lead_contact_attempts
    ADD CONSTRAINT fk_lead_attempt_user FOREIGN KEY (created_by_id) REFERENCES public.users(id);


--
-- Name: lead_follow_ups fk_lead_follow_up_assignee; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lead_follow_ups
    ADD CONSTRAINT fk_lead_follow_up_assignee FOREIGN KEY (assigned_to_id) REFERENCES public.users(id);


--
-- Name: lead_follow_ups fk_lead_follow_up_cancelled_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lead_follow_ups
    ADD CONSTRAINT fk_lead_follow_up_cancelled_by FOREIGN KEY (cancelled_by_id) REFERENCES public.users(id);


--
-- Name: lead_follow_ups fk_lead_follow_up_completed_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lead_follow_ups
    ADD CONSTRAINT fk_lead_follow_up_completed_by FOREIGN KEY (completed_by_id) REFERENCES public.users(id);


--
-- Name: lead_follow_ups fka4834s99f7mhq9u32e66fmnfb; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lead_follow_ups
    ADD CONSTRAINT fka4834s99f7mhq9u32e66fmnfb FOREIGN KEY (lead_id) REFERENCES public.leads(id);


--
-- Name: workspace_chat_messages fkarw6v2uyps7c3qmh6x6qsd6k7; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workspace_chat_messages
    ADD CONSTRAINT fkarw6v2uyps7c3qmh6x6qsd6k7 FOREIGN KEY (workspace_id) REFERENCES public.business_workspaces(id);


--
-- Name: campaigns fkceehtimiqjkm295dakslu9dps; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.campaigns
    ADD CONSTRAINT fkceehtimiqjkm295dakslu9dps FOREIGN KEY (workspace_id) REFERENCES public.business_workspaces(id);


--
-- Name: campaign_spends fkchcl1adkwsmia2cco3mpcjbx7; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.campaign_spends
    ADD CONSTRAINT fkchcl1adkwsmia2cco3mpcjbx7 FOREIGN KEY (campaign_id) REFERENCES public.campaigns(id);


--
-- Name: contracts fkcs6csm327inhmpra4v01ss7kb; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.contracts
    ADD CONSTRAINT fkcs6csm327inhmpra4v01ss7kb FOREIGN KEY (checklist_item_id) REFERENCES public.checklist_items(id);


--
-- Name: lead_stage_history fkesbl9rajwpgydtl0d1k1df4r4; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lead_stage_history
    ADD CONSTRAINT fkesbl9rajwpgydtl0d1k1df4r4 FOREIGN KEY (lead_id) REFERENCES public.leads(id);


--
-- Name: trials fkevh7lndxfc6ijoah9dtw3ibj6; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trials
    ADD CONSTRAINT fkevh7lndxfc6ijoah9dtw3ibj6 FOREIGN KEY (workspace_id) REFERENCES public.business_workspaces(id);


--
-- Name: users fkf1g4y3ex8it4tq662s32uwmbl; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT fkf1g4y3ex8it4tq662s32uwmbl FOREIGN KEY (employee_role_id) REFERENCES public.employee_roles(id);


--
-- Name: leads fkf5okqmm1apco959009ic8ptnr; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.leads
    ADD CONSTRAINT fkf5okqmm1apco959009ic8ptnr FOREIGN KEY (campaign_id) REFERENCES public.campaigns(id);


--
-- Name: leads fkf996hjs71plr18yca3d5lfke; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.leads
    ADD CONSTRAINT fkf996hjs71plr18yca3d5lfke FOREIGN KEY (workspace_id) REFERENCES public.business_workspaces(id);


--
-- Name: workspace_assignments fkgd98bakuf5cglob4fc51dt6i8; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workspace_assignments
    ADD CONSTRAINT fkgd98bakuf5cglob4fc51dt6i8 FOREIGN KEY (workspace_id) REFERENCES public.business_workspaces(id);


--
-- Name: checklist_items fkhf41vn6dy1oduca6r0s2ki1o7; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.checklist_items
    ADD CONSTRAINT fkhf41vn6dy1oduca6r0s2ki1o7 FOREIGN KEY (workspace_id) REFERENCES public.business_workspaces(id);


--
-- Name: meeting_attendees fkjrrh506w4qj7m1kap6fup86ni; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_attendees
    ADD CONSTRAINT fkjrrh506w4qj7m1kap6fup86ni FOREIGN KEY (meeting_id) REFERENCES public.meetings(id);


--
-- Name: notifications fkkmav63uxwcq0ae7nbmu312a1u; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT fkkmav63uxwcq0ae7nbmu312a1u FOREIGN KEY (meeting_id) REFERENCES public.meetings(id);


--
-- Name: payouts fkkq066yklfcexkh0n60mum74r0; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payouts
    ADD CONSTRAINT fkkq066yklfcexkh0n60mum74r0 FOREIGN KEY (employee_id) REFERENCES public.users(id);


--
-- Name: contracts fkm092gmg151fyj5imue876jwhr; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.contracts
    ADD CONSTRAINT fkm092gmg151fyj5imue876jwhr FOREIGN KEY (workspace_id) REFERENCES public.business_workspaces(id);


--
-- Name: service_pauses fkmdl8y1qxs9c9ad1abosjit6gb; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.service_pauses
    ADD CONSTRAINT fkmdl8y1qxs9c9ad1abosjit6gb FOREIGN KEY (workspace_id) REFERENCES public.business_workspaces(id);


--
-- Name: workspace_chat_attachments fkmn5u1d728wkc9xbugmyap7hlv; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workspace_chat_attachments
    ADD CONSTRAINT fkmn5u1d728wkc9xbugmyap7hlv FOREIGN KEY (message_id) REFERENCES public.workspace_chat_messages(id);


--
-- Name: workspace_lifecycle_history fknsmjbs91ol8sjh492srox2mcd; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workspace_lifecycle_history
    ADD CONSTRAINT fknsmjbs91ol8sjh492srox2mcd FOREIGN KEY (workspace_id) REFERENCES public.business_workspaces(id);


--
-- Name: meetings fkohxwul6ghj4mrme1d1u0lx8rc; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meetings
    ADD CONSTRAINT fkohxwul6ghj4mrme1d1u0lx8rc FOREIGN KEY (checklist_item_id) REFERENCES public.checklist_items(id);


--
-- Name: meetings fkotlmb2d33olkhhwpo1uvg4n2o; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meetings
    ADD CONSTRAINT fkotlmb2d33olkhhwpo1uvg4n2o FOREIGN KEY (workspace_id) REFERENCES public.business_workspaces(id);


--
-- Name: workspace_assignments fkps29lmsajv1gbcxcv1sffev8f; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workspace_assignments
    ADD CONSTRAINT fkps29lmsajv1gbcxcv1sffev8f FOREIGN KEY (employee_id) REFERENCES public.users(id);


--
-- Name: business_workspaces fkq21b4s3trs6wc1h7ll37f2id0; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.business_workspaces
    ADD CONSTRAINT fkq21b4s3trs6wc1h7ll37f2id0 FOREIGN KEY (sales_closer_id) REFERENCES public.users(id);


--
-- Name: payouts fkqad2tl25th7yifev9xy7lukk3; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payouts
    ADD CONSTRAINT fkqad2tl25th7yifev9xy7lukk3 FOREIGN KEY (workspace_id) REFERENCES public.business_workspaces(id);


--
-- Name: notifications fkqqnsjxlwleyjbxlmm213jaj3f; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT fkqqnsjxlwleyjbxlmm213jaj3f FOREIGN KEY (recipient_id) REFERENCES public.users(id);


--
-- Name: client_intake_forms fkr6ojnxf0f5yqyegjkl6w082oh; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.client_intake_forms
    ADD CONSTRAINT fkr6ojnxf0f5yqyegjkl6w082oh FOREIGN KEY (workspace_id) REFERENCES public.business_workspaces(id);


--
-- Name: client_payments fkrxc4xaw5290ubfq11igmiagqj; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.client_payments
    ADD CONSTRAINT fkrxc4xaw5290ubfq11igmiagqj FOREIGN KEY (workspace_id) REFERENCES public.business_workspaces(id);


--
-- Name: meetings fks8xt5a3xb1mlux79sbulsxi90; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meetings
    ADD CONSTRAINT fks8xt5a3xb1mlux79sbulsxi90 FOREIGN KEY (assigned_user_id) REFERENCES public.users(id);


--
-- Name: private_chat_attachments fkxjnxflrpxm52rn3bqqftd64e; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.private_chat_attachments
    ADD CONSTRAINT fkxjnxflrpxm52rn3bqqftd64e FOREIGN KEY (message_id) REFERENCES public.private_chat_messages(id);


--
-- Name: lead_intake_mappings lead_intake_mappings_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lead_intake_mappings
    ADD CONSTRAINT lead_intake_mappings_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: lead_intake_mappings lead_intake_mappings_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lead_intake_mappings
    ADD CONSTRAINT lead_intake_mappings_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.business_workspaces(id) ON DELETE CASCADE;


--
-- Name: lead_sheet_connections lead_sheet_connections_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lead_sheet_connections
    ADD CONSTRAINT lead_sheet_connections_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.business_workspaces(id) ON DELETE CASCADE;


--
-- Name: leads leads_owner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.leads
    ADD CONSTRAINT leads_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: meeting_invitation_deliveries meeting_invitation_deliveries_meeting_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_invitation_deliveries
    ADD CONSTRAINT meeting_invitation_deliveries_meeting_id_fkey FOREIGN KEY (meeting_id) REFERENCES public.meetings(id) ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--

\unrestrict L1r5umumWaREZFkUl19R4ZNwHo023fCCuIkX7cpll9yfJdGuaKv5oFyYgcWgFjh


-- Runtime application access.
GRANT USAGE ON SCHEMA public TO scalemint_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO scalemint_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO scalemint_app;

