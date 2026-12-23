-- AlterTable
ALTER TABLE "curve" ADD COLUMN     "forecast_survey_date" DATE;

-- CreateTable
CREATE TABLE "curve_forecast_interval" (
    "curve_id" UUID NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "value" DECIMAL(65,30) NOT NULL,

    CONSTRAINT "curve_forecast_interval_pkey" PRIMARY KEY ("curve_id","start_date")
);

-- AddForeignKey
ALTER TABLE "curve_forecast_interval" ADD CONSTRAINT "curve_forecast_interval_curve_id_fkey" FOREIGN KEY ("curve_id") REFERENCES "curve"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
