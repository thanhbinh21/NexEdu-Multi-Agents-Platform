-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('LEARNER', 'CREATOR', 'STUDENT', 'ADMIN');

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'BANNED', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "OAuthProvider" AS ENUM ('GOOGLE');

-- CreateEnum
CREATE TYPE "OAuthIntent" AS ENUM ('LOGIN', 'LINK', 'REAUTH');

-- CreateEnum
CREATE TYPE "OAuthHandoffIntent" AS ENUM ('LOGIN', 'LINK', 'REAUTH');

-- CreateEnum
CREATE TYPE "AuthChallengePurpose" AS ENUM ('REGISTER', 'EMAIL_VERIFY', 'REAUTH');

-- CreateEnum
CREATE TYPE "PasswordResetPurpose" AS ENUM ('PASSWORD_RESET', 'PASSWORD_SETUP');

-- CreateEnum
CREATE TYPE "SessionPersistence" AS ENUM ('SESSION', 'PERSISTENT');

-- CreateEnum
CREATE TYPE "OAuthOrigin" AS ENUM ('LOGIN', 'REGISTER');

-- CreateEnum
CREATE TYPE "SupportTicketStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'CLOSED');

-- CreateEnum
CREATE TYPE "SupportTicketCategory" AS ENUM ('PAYMENT', 'COURSE', 'ACCOUNT', 'SYSTEM', 'OTHER');

-- CreateEnum
CREATE TYPE "SupportTicketPriority" AS ENUM ('LOW', 'NORMAL', 'HIGH');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "avatar" TEXT,
    "avatar_customized" BOOLEAN NOT NULL DEFAULT false,
    "role" "UserRole" NOT NULL DEFAULT 'LEARNER',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "source_type" TEXT NOT NULL DEFAULT 'CREDENTIALS',
    "last_login_at" TIMESTAMP(3),
    "email_verified_at" TIMESTAMP(3),
    "password_set_at" TIMESTAMP(3),
    "legacy_auth_allowed" BOOLEAN NOT NULL DEFAULT false,
    "auth_version" INTEGER NOT NULL DEFAULT 0,
    "status" "UserStatus" NOT NULL DEFAULT 'ACTIVE',
    "became_instructor_at" TIMESTAMP(3),
    "username" TEXT,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "oauth_identities" (
    "id" TEXT NOT NULL,
    "provider" "OAuthProvider" NOT NULL,
    "provider_subject" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "oauth_identities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "oauth_states" (
    "id" TEXT NOT NULL,
    "state_hash" TEXT NOT NULL,
    "nonce_hash" TEXT NOT NULL,
    "code_verifier_hash" TEXT NOT NULL,
    "intent" "OAuthIntent" NOT NULL,
    "origin" "OAuthOrigin" NOT NULL DEFAULT 'LOGIN',
    "user_id" TEXT,
    "session_id" TEXT,
    "return_to" TEXT,
    "remember_me" BOOLEAN NOT NULL DEFAULT false,
    "session_expires_at" TIMESTAMP(3),
    "auth_version" INTEGER,
    "session_revision" TEXT,
    "reauth_challenge_id" TEXT,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "consumed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "oauth_states_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "oauth_handoffs" (
    "id" TEXT NOT NULL,
    "code_hash" TEXT NOT NULL,
    "intent" "OAuthHandoffIntent" NOT NULL DEFAULT 'LOGIN',
    "user_id" TEXT NOT NULL,
    "session_id" TEXT,
    "return_to" TEXT,
    "remember_me" BOOLEAN NOT NULL DEFAULT false,
    "session_expires_at" TIMESTAMP(3),
    "auth_version" INTEGER,
    "session_revision" TEXT,
    "reauth_challenge_id" TEXT,
    "provider_subject" TEXT,
    "provider_email" TEXT,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "consumed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "oauth_handoffs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "password_reset_tokens" (
    "id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "purpose" "PasswordResetPurpose" NOT NULL DEFAULT 'PASSWORD_RESET',
    "expires_at" TIMESTAMP(3) NOT NULL,
    "used_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "password_reset_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "persistence" "SessionPersistence",
    "session_id" TEXT,
    "consumed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auth_sessions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "method" TEXT NOT NULL,
    "persistence" "SessionPersistence" NOT NULL,
    "device_label" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMP(3) NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),

    CONSTRAINT "auth_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auth_challenges" (
    "id" TEXT NOT NULL,
    "ticket_hash" TEXT NOT NULL,
    "purpose" "AuthChallengePurpose" NOT NULL,
    "email" TEXT NOT NULL,
    "user_id" TEXT,
    "session_id" TEXT,
    "otp_hash" TEXT,
    "code_version" INTEGER NOT NULL DEFAULT 1,
    "attempt_count" INTEGER NOT NULL DEFAULT 0,
    "resend_count" INTEGER NOT NULL DEFAULT 0,
    "auth_version" INTEGER,
    "session_revision" TEXT,
    "payload" JSONB,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "consumed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auth_challenges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" TEXT NOT NULL,
    "actor_id" TEXT NOT NULL,
    "actor_role" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "resource_type" TEXT,
    "resource_id" TEXT,
    "target_label" TEXT,
    "payload" JSONB,
    "trace_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "system_configs" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "description" TEXT,
    "updated_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "system_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_tickets" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "course_id" TEXT,
    "order_id" TEXT,
    "source_route" TEXT,
    "trace_id" TEXT,
    "subject" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "category" "SupportTicketCategory" NOT NULL DEFAULT 'OTHER',
    "status" "SupportTicketStatus" NOT NULL DEFAULT 'OPEN',
    "priority" "SupportTicketPriority" NOT NULL DEFAULT 'NORMAL',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "closed_at" TIMESTAMP(3),
    "context_verified_at" TIMESTAMP(3),
    "context_evidence_hash" TEXT,
    "case_version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "support_tickets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_ticket_replies" (
    "id" TEXT NOT NULL,
    "ticket_id" TEXT NOT NULL,
    "author_id" TEXT NOT NULL,
    "author_role" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "support_ticket_replies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_case_events" (
    "id" TEXT NOT NULL,
    "ticket_id" TEXT NOT NULL,
    "event_type" TEXT NOT NULL,
    "actor_id" TEXT NOT NULL,
    "actor_role" TEXT NOT NULL,
    "reason" TEXT,
    "evidence_hash" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "support_case_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "instructor_requests" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "request_type" TEXT NOT NULL DEFAULT 'APPLICATION',
    "full_name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "date_of_birth" TIMESTAMP(3),
    "address" TEXT,
    "expertise" TEXT NOT NULL,
    "specialization" TEXT NOT NULL,
    "experience_years" INTEGER NOT NULL,
    "current_job" TEXT,
    "bio" TEXT NOT NULL,
    "github" TEXT,
    "linkedin" TEXT,
    "website" TEXT,
    "youtube" TEXT,
    "cv_file" TEXT,
    "certificate_file" TEXT,
    "cv_media_id" TEXT,
    "certificate_media_id" TEXT,
    "supporting_document_media_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "identity_card" TEXT,
    "avatar" TEXT,
    "professional_evidence" JSONB,
    "course_title" TEXT,
    "course_category" TEXT,
    "course_description" TEXT,
    "target_students" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "reviewed_by" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "rejection_reason" TEXT,

    CONSTRAINT "instructor_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "creator_credentials" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "version" INTEGER NOT NULL DEFAULT 1,
    "policy_version" TEXT NOT NULL DEFAULT 'platform-governance.v1',
    "reason" TEXT,
    "effective_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewed_by" TEXT,
    "appeal_status" TEXT NOT NULL DEFAULT 'NONE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "creator_credentials_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "creator_access_requests" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "reviewed_by" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "rejection_reason" TEXT,
    "invitation_code_hash" TEXT,
    "invitation_otp_hash" TEXT,
    "invitation_version" INTEGER NOT NULL DEFAULT 0,
    "invitation_attempt_count" INTEGER NOT NULL DEFAULT 0,
    "invitation_expires_at" TIMESTAMP(3),
    "invitation_used_at" TIMESTAMP(3),
    "email_delivery_status" TEXT NOT NULL DEFAULT 'NOT_SENT',
    "email_delivery_message_id" TEXT,
    "email_delivery_error" TEXT,
    "user_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "creator_access_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "creator_invitation_outbox" (
    "id" TEXT NOT NULL,
    "request_id" TEXT NOT NULL,
    "invitation_version" INTEGER NOT NULL,
    "encrypted_code" TEXT,
    "trace_id" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "attempt_count" INTEGER NOT NULL DEFAULT 0,
    "next_attempt_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lease_token" TEXT,
    "lease_expires_at" TIMESTAMP(3),
    "last_error" TEXT,
    "delivered_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "creator_invitation_outbox_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "creator_credential_decisions" (
    "id" TEXT NOT NULL,
    "credential_id" TEXT NOT NULL,
    "command_id" TEXT NOT NULL,
    "idempotency_key" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "from_status" TEXT NOT NULL,
    "to_status" TEXT NOT NULL,
    "actor_id" TEXT NOT NULL,
    "actor_role" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "policy_version" TEXT NOT NULL,
    "trace_id" TEXT,
    "evidence_hash" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "creator_credential_decisions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_outbox" (
    "id" TEXT NOT NULL,
    "event_id" TEXT NOT NULL,
    "recipient_user_id" TEXT NOT NULL,
    "recipient_role" TEXT,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "source_service" TEXT NOT NULL,
    "source_resource_type" TEXT NOT NULL,
    "source_resource_id" TEXT NOT NULL,
    "trace_id" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "attempt_count" INTEGER NOT NULL DEFAULT 0,
    "next_attempt_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_error" TEXT,
    "delivered_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "notification_outbox_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_capability_grants" (
    "id" TEXT NOT NULL,
    "grantee_id" TEXT NOT NULL,
    "capability" TEXT NOT NULL,
    "scope" TEXT NOT NULL DEFAULT 'GLOBAL',
    "valid_from" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),
    "revoked_by" TEXT,
    "granted_by" TEXT NOT NULL,
    "approval_ref" TEXT NOT NULL,
    "reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "admin_capability_grants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_reauth_proofs" (
    "id" TEXT NOT NULL,
    "actor_id" TEXT NOT NULL,
    "session_id" TEXT,
    "operation" TEXT NOT NULL,
    "target_id" TEXT NOT NULL,
    "payload_hash" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "consumed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_reauth_proofs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_username_key" ON "users"("username");

-- CreateIndex
CREATE INDEX "oauth_identities_user_id_idx" ON "oauth_identities"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "oauth_identities_provider_provider_subject_key" ON "oauth_identities"("provider", "provider_subject");

-- CreateIndex
CREATE UNIQUE INDEX "oauth_identities_provider_user_id_key" ON "oauth_identities"("provider", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "oauth_states_state_hash_key" ON "oauth_states"("state_hash");

-- CreateIndex
CREATE INDEX "oauth_states_expires_at_idx" ON "oauth_states"("expires_at");

-- CreateIndex
CREATE INDEX "oauth_states_user_id_idx" ON "oauth_states"("user_id");

-- CreateIndex
CREATE INDEX "oauth_states_session_id_idx" ON "oauth_states"("session_id");

-- CreateIndex
CREATE UNIQUE INDEX "oauth_handoffs_code_hash_key" ON "oauth_handoffs"("code_hash");

-- CreateIndex
CREATE INDEX "oauth_handoffs_user_id_idx" ON "oauth_handoffs"("user_id");

-- CreateIndex
CREATE INDEX "oauth_handoffs_expires_at_idx" ON "oauth_handoffs"("expires_at");

-- CreateIndex
CREATE INDEX "oauth_handoffs_session_id_idx" ON "oauth_handoffs"("session_id");

-- CreateIndex
CREATE UNIQUE INDEX "password_reset_tokens_token_hash_key" ON "password_reset_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "password_reset_tokens_user_id_idx" ON "password_reset_tokens"("user_id");

-- CreateIndex
CREATE INDEX "password_reset_tokens_token_hash_idx" ON "password_reset_tokens"("token_hash");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_token_key" ON "refresh_tokens"("token");

-- CreateIndex
CREATE INDEX "refresh_tokens_user_id_idx" ON "refresh_tokens"("user_id");

-- CreateIndex
CREATE INDEX "refresh_tokens_session_id_idx" ON "refresh_tokens"("session_id");

-- CreateIndex
CREATE INDEX "auth_sessions_user_id_created_at_idx" ON "auth_sessions"("user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "auth_sessions_user_id_revoked_at_expires_at_idx" ON "auth_sessions"("user_id", "revoked_at", "expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "auth_challenges_ticket_hash_key" ON "auth_challenges"("ticket_hash");

-- CreateIndex
CREATE INDEX "auth_challenges_user_id_purpose_idx" ON "auth_challenges"("user_id", "purpose");

-- CreateIndex
CREATE INDEX "auth_challenges_email_purpose_idx" ON "auth_challenges"("email", "purpose");

-- CreateIndex
CREATE INDEX "auth_challenges_expires_at_idx" ON "auth_challenges"("expires_at");

-- CreateIndex
CREATE INDEX "auth_challenges_session_id_idx" ON "auth_challenges"("session_id");

-- CreateIndex
CREATE INDEX "audit_logs_actor_id_idx" ON "audit_logs"("actor_id");

-- CreateIndex
CREATE INDEX "audit_logs_action_idx" ON "audit_logs"("action");

-- CreateIndex
CREATE INDEX "audit_logs_resource_type_idx" ON "audit_logs"("resource_type");

-- CreateIndex
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs"("created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "system_configs_key_key" ON "system_configs"("key");

-- CreateIndex
CREATE INDEX "system_configs_updated_at_idx" ON "system_configs"("updated_at" DESC);

-- CreateIndex
CREATE INDEX "support_tickets_user_id_idx" ON "support_tickets"("user_id");

-- CreateIndex
CREATE INDEX "support_tickets_course_id_idx" ON "support_tickets"("course_id");

-- CreateIndex
CREATE INDEX "support_tickets_order_id_idx" ON "support_tickets"("order_id");

-- CreateIndex
CREATE INDEX "support_tickets_status_idx" ON "support_tickets"("status");

-- CreateIndex
CREATE INDEX "support_tickets_category_idx" ON "support_tickets"("category");

-- CreateIndex
CREATE INDEX "support_tickets_created_at_idx" ON "support_tickets"("created_at" DESC);

-- CreateIndex
CREATE INDEX "support_ticket_replies_ticket_id_idx" ON "support_ticket_replies"("ticket_id");

-- CreateIndex
CREATE INDEX "support_ticket_replies_author_id_idx" ON "support_ticket_replies"("author_id");

-- CreateIndex
CREATE INDEX "support_ticket_replies_created_at_idx" ON "support_ticket_replies"("created_at" DESC);

-- CreateIndex
CREATE INDEX "support_case_events_ticket_id_created_at_idx" ON "support_case_events"("ticket_id", "created_at");

-- CreateIndex
CREATE INDEX "support_case_events_event_type_created_at_idx" ON "support_case_events"("event_type", "created_at");

-- CreateIndex
CREATE INDEX "instructor_requests_user_id_idx" ON "instructor_requests"("user_id");

-- CreateIndex
CREATE INDEX "instructor_requests_status_idx" ON "instructor_requests"("status");

-- CreateIndex
CREATE UNIQUE INDEX "creator_credentials_user_id_key" ON "creator_credentials"("user_id");

-- CreateIndex
CREATE INDEX "creator_credentials_status_idx" ON "creator_credentials"("status");

-- CreateIndex
CREATE INDEX "creator_credentials_effective_at_idx" ON "creator_credentials"("effective_at");

-- CreateIndex
CREATE UNIQUE INDEX "creator_access_requests_email_key" ON "creator_access_requests"("email");

-- CreateIndex
CREATE UNIQUE INDEX "creator_access_requests_user_id_key" ON "creator_access_requests"("user_id");

-- CreateIndex
CREATE INDEX "creator_access_requests_status_created_at_idx" ON "creator_access_requests"("status", "created_at" DESC);

-- CreateIndex
CREATE INDEX "creator_access_requests_email_delivery_status_updated_at_idx" ON "creator_access_requests"("email_delivery_status", "updated_at");

-- CreateIndex
CREATE INDEX "creator_access_requests_invitation_code_hash_idx" ON "creator_access_requests"("invitation_code_hash");

-- CreateIndex
CREATE INDEX "creator_invitation_outbox_status_next_attempt_at_idx" ON "creator_invitation_outbox"("status", "next_attempt_at");

-- CreateIndex
CREATE INDEX "creator_invitation_outbox_request_id_invitation_version_idx" ON "creator_invitation_outbox"("request_id", "invitation_version");

-- CreateIndex
CREATE UNIQUE INDEX "creator_invitation_outbox_request_id_invitation_version_key" ON "creator_invitation_outbox"("request_id", "invitation_version");

-- CreateIndex
CREATE UNIQUE INDEX "creator_credential_decisions_command_id_key" ON "creator_credential_decisions"("command_id");

-- CreateIndex
CREATE UNIQUE INDEX "creator_credential_decisions_idempotency_key_key" ON "creator_credential_decisions"("idempotency_key");

-- CreateIndex
CREATE INDEX "creator_credential_decisions_credential_id_created_at_idx" ON "creator_credential_decisions"("credential_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "creator_credential_decisions_action_created_at_idx" ON "creator_credential_decisions"("action", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "notification_outbox_event_id_key" ON "notification_outbox"("event_id");

-- CreateIndex
CREATE INDEX "notification_outbox_status_next_attempt_at_idx" ON "notification_outbox"("status", "next_attempt_at");

-- CreateIndex
CREATE INDEX "notification_outbox_source_service_source_resource_type_sou_idx" ON "notification_outbox"("source_service", "source_resource_type", "source_resource_id");

-- CreateIndex
CREATE INDEX "admin_capability_grants_grantee_id_capability_revoked_at_idx" ON "admin_capability_grants"("grantee_id", "capability", "revoked_at");

-- CreateIndex
CREATE INDEX "admin_capability_grants_expires_at_idx" ON "admin_capability_grants"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "admin_reauth_proofs_token_hash_key" ON "admin_reauth_proofs"("token_hash");

-- CreateIndex
CREATE INDEX "admin_reauth_proofs_actor_id_operation_expires_at_idx" ON "admin_reauth_proofs"("actor_id", "operation", "expires_at");

-- AddForeignKey
ALTER TABLE "oauth_identities" ADD CONSTRAINT "oauth_identities_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "oauth_states" ADD CONSTRAINT "oauth_states_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "oauth_states" ADD CONSTRAINT "oauth_states_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "auth_sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "oauth_handoffs" ADD CONSTRAINT "oauth_handoffs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "oauth_handoffs" ADD CONSTRAINT "oauth_handoffs_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "auth_sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "password_reset_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "auth_sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auth_sessions" ADD CONSTRAINT "auth_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auth_challenges" ADD CONSTRAINT "auth_challenges_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auth_challenges" ADD CONSTRAINT "auth_challenges_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "auth_sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_ticket_replies" ADD CONSTRAINT "support_ticket_replies_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "support_tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_case_events" ADD CONSTRAINT "support_case_events_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "support_tickets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creator_credentials" ADD CONSTRAINT "creator_credentials_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creator_access_requests" ADD CONSTRAINT "creator_access_requests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creator_invitation_outbox" ADD CONSTRAINT "creator_invitation_outbox_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "creator_access_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creator_credential_decisions" ADD CONSTRAINT "creator_credential_decisions_credential_id_fkey" FOREIGN KEY ("credential_id") REFERENCES "creator_credentials"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_capability_grants" ADD CONSTRAINT "admin_capability_grants_grantee_id_fkey" FOREIGN KEY ("grantee_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_reauth_proofs" ADD CONSTRAINT "admin_reauth_proofs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Native SQL invariants (Phase 2 clean baseline)
ALTER TABLE "instructor_requests"
  ADD CONSTRAINT "instructor_requests_request_type_check"
  CHECK ("request_type" IN ('APPLICATION', 'EVIDENCE_UPDATE'));

CREATE UNIQUE INDEX "users_normalized_email_key" ON "users" (lower(btrim("email")));
