-- Convert Order.status from the OrderStatus enum back to a plain TEXT column.
-- The Zod enum at the schema boundary (`orderStatusSchema` in src/schemas/order.ts)
-- is the single source of truth for the value set, with `assertOrderStatus` as the
-- domain-side guard at every persistence -> UI seam. Keeping the column as TEXT
-- means the Prisma client returns `string` and the seam is validated by Zod rather
-- than by an unsafe `as OrderStatus` cast.
--
-- We do the conversion in place rather than DROP/ADD so existing rows (and the
-- "Order_status_idx" index) are preserved. The default must be dropped before the
-- type change because the literal 'DRAFT' default is bound to the old enum type;
-- we re-apply it (as TEXT) after the cast.

-- AlterTable
ALTER TABLE "Order" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "Order" ALTER COLUMN "status" TYPE TEXT USING "status"::TEXT;
ALTER TABLE "Order" ALTER COLUMN "status" SET DEFAULT 'DRAFT';

-- DropEnum
DROP TYPE "OrderStatus";
