/*
  Warnings:

  - You are about to drop the column `forecast_survey_date` on the `curve` table. All the data in the column will be lost.
  - You are about to drop the `curve_forecast_interval` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "curve_forecast_interval" DROP CONSTRAINT "curve_forecast_interval_curve_id_fkey";

-- AlterTable
ALTER TABLE "curve" DROP COLUMN "forecast_survey_date";

-- DropTable
DROP TABLE "curve_forecast_interval";
