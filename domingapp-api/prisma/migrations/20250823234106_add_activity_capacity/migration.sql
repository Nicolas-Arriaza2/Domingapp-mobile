-- AlterTable
ALTER TABLE "public"."Activity" ADD COLUMN     "capacity" INTEGER;

-- CreateIndex
CREATE INDEX "Activity_type_idx" ON "public"."Activity"("type");
