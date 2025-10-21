/*
  Warnings:

  - A unique constraint covering the columns `[profileId,order]` on the table `Photo` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[userId,activityId]` on the table `Ticket` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateIndex
CREATE INDEX "Photo_profileId_idx" ON "public"."Photo"("profileId");

-- CreateIndex
CREATE UNIQUE INDEX "Photo_profileId_order_key" ON "public"."Photo"("profileId", "order");

-- CreateIndex
CREATE UNIQUE INDEX "Ticket_userId_activityId_key" ON "public"."Ticket"("userId", "activityId");
