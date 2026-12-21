-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "accounts" (
    "id" UUID NOT NULL,
    "fullName" STRING(100) NOT NULL,
    "username" STRING(30) NOT NULL,
    "normalizedUsername" STRING(30) NOT NULL,
    "email" STRING(254) NOT NULL,
    "normalizedEmail" STRING(254) NOT NULL,
    "passwordHash" STRING(255) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "accounts_pkey" PRIMARY KEY ("id")
);

-- CockroachDB v26.1+ creates tables schema-locked by default. Unlock for index DDL.
ALTER TABLE "accounts" SET (schema_locked = false);

-- CreateIndex
CREATE UNIQUE INDEX "accounts_normalizedUsername_key" ON "accounts"("normalizedUsername");

-- CreateIndex
CREATE UNIQUE INDEX "accounts_normalizedEmail_key" ON "accounts"("normalizedEmail");

-- CreateIndex
CREATE INDEX "accounts_createdAt_idx" ON "accounts"("createdAt");

-- Restore CockroachDB's schema lock after all DDL is complete.
ALTER TABLE "accounts" SET (schema_locked = true);
