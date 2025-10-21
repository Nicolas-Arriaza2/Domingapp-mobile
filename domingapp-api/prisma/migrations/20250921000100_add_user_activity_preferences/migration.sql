-- Migration for UserActivityPreference table and relations
-- Create user activity preference join table
CREATE TABLE "UserActivityPreference" (
    "userId" TEXT NOT NULL,
    "activityId" TEXT NOT NULL,
    "selectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "UserActivityPreference_pkey" PRIMARY KEY ("userId", "activityId")
);

-- Indexes to accelerate lookups
CREATE INDEX "UserActivityPreference_activityId_idx" ON "UserActivityPreference"("activityId");
CREATE INDEX "UserActivityPreference_selectedAt_idx" ON "UserActivityPreference"("selectedAt");

-- Foreign keys
ALTER TABLE "UserActivityPreference"
    ADD CONSTRAINT "UserActivityPreference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "UserActivityPreference"
    ADD CONSTRAINT "UserActivityPreference_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "Activity"("id") ON DELETE CASCADE ON UPDATE CASCADE;
