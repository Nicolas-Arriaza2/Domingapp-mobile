-- CreateTable
CREATE TABLE "public"."Interest" (
    "slug" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "isOffered" BOOLEAN NOT NULL DEFAULT true,
    "groupKey" TEXT,

    CONSTRAINT "Interest_pkey" PRIMARY KEY ("slug")
);

-- CreateTable
CREATE TABLE "public"."UserInterest" (
    "userId" TEXT NOT NULL,
    "interestSlug" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserInterest_pkey" PRIMARY KEY ("userId","interestSlug")
);

-- CreateTable
CREATE TABLE "public"."ActivityInterest" (
    "activityId" TEXT NOT NULL,
    "interestSlug" TEXT NOT NULL,

    CONSTRAINT "ActivityInterest_pkey" PRIMARY KEY ("activityId","interestSlug")
);

-- CreateIndex
CREATE INDEX "Interest_isOffered_idx" ON "public"."Interest"("isOffered");

-- CreateIndex
CREATE INDEX "Interest_groupKey_idx" ON "public"."Interest"("groupKey");

-- CreateIndex
CREATE INDEX "UserInterest_interestSlug_idx" ON "public"."UserInterest"("interestSlug");

-- CreateIndex
CREATE INDEX "ActivityInterest_interestSlug_idx" ON "public"."ActivityInterest"("interestSlug");

-- AddForeignKey
ALTER TABLE "public"."UserInterest" ADD CONSTRAINT "UserInterest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."UserInterest" ADD CONSTRAINT "UserInterest_interestSlug_fkey" FOREIGN KEY ("interestSlug") REFERENCES "public"."Interest"("slug") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ActivityInterest" ADD CONSTRAINT "ActivityInterest_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "public"."Activity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ActivityInterest" ADD CONSTRAINT "ActivityInterest_interestSlug_fkey" FOREIGN KEY ("interestSlug") REFERENCES "public"."Interest"("slug") ON DELETE CASCADE ON UPDATE CASCADE;
