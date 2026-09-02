-- PostgreSQL requires an enum value to be committed before it is used by a
-- default or data statement. Keep this additive migration separate from the
-- boundary tables that use SEPAY.
ALTER TYPE "PaymentMethod" ADD VALUE IF NOT EXISTS 'SEPAY';
