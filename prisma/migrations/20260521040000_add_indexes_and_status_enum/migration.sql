-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'COMPLETED', 'CANCELLED');

-- AlterTable: swap Order.status from TEXT to the OrderStatus enum.
-- The default must be dropped before the type change because the literal 'DRAFT'
-- default is bound to the old TEXT type. We re-apply it after the cast.
ALTER TABLE "Order" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "Order" ALTER COLUMN "status" TYPE "OrderStatus" USING "status"::"OrderStatus";
ALTER TABLE "Order" ALTER COLUMN "status" SET DEFAULT 'DRAFT';

-- CreateIndex
CREATE INDEX "LabTest_active_idx" ON "LabTest"("active");

-- CreateIndex
CREATE INDEX "OrderLine_labTestId_idx" ON "OrderLine"("labTestId");
