-- AlterEnum
ALTER TYPE "investment_title_type" ADD VALUE 'TREASURY_BOND';

-- AlterTable
ALTER TABLE "simulation_result" ADD COLUMN     "custody_fee" DECIMAL(65,30) NOT NULL DEFAULT 0;
