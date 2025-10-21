-- CreateEnum
CREATE TYPE "public"."NotificationType" AS ENUM ('LIKE_RECEIVED', 'PAYMENT_APPROVED', 'PAYMENT_PENDING_REMINDER', 'SUBSCRIPTION_EXPIRY_SOON', 'SUBSCRIPTION_EXPIRED');

-- CreateTable
CREATE TABLE "public"."NotificationEvent" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "public"."NotificationType" NOT NULL,
    "dedupKey" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" TIMESTAMP(3),

    CONSTRAINT "NotificationEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "NotificationEvent_dedupKey_key" ON "public"."NotificationEvent"("dedupKey");

-- CreateIndex
CREATE INDEX "NotificationEvent_userId_type_createdAt_idx" ON "public"."NotificationEvent"("userId", "type", "createdAt");

-- AddForeignKey
ALTER TABLE "public"."NotificationEvent" ADD CONSTRAINT "NotificationEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
