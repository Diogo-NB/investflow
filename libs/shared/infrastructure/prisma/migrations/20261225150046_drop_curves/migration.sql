/*
  Warnings:

  - You are about to drop the column `curve_id` on the `simulation` table. All the data in the column will be lost.
  - You are about to drop the `curve` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `curve_interval` table. If the table is not empty, all the data it contains will be lost.
  - Made the column `values_revision_published_through` on table `index_forecast` required. This step will fail if there are existing NULL values in that column.

*/
-- DropForeignKey
ALTER TABLE "curve_interval" DROP CONSTRAINT "curve_interval_curve_id_fkey";

-- DropForeignKey
ALTER TABLE "simulation" DROP CONSTRAINT "simulation_curve_id_fkey";

-- DropIndex
DROP INDEX "simulation_curve_id_idx";

-- AlterTable
ALTER TABLE "index_forecast" ALTER COLUMN "values_revision_published_through" SET NOT NULL;

-- AlterTable
ALTER TABLE "simulation" DROP COLUMN "curve_id";

-- DropTable
DROP TABLE "curve";

-- DropTable
DROP TABLE "curve_interval";
