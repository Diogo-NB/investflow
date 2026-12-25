-- AlterTable
ALTER TABLE "simulation" ADD COLUMN     "forecast_id" UUID;

-- CreateTable
CREATE TABLE "index_forecast" (
    "id" UUID NOT NULL,
    "owner_id" TEXT NOT NULL,
    "index" "economic_index" NOT NULL,
    "name" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "values_revision" INTEGER NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "index_forecast_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "index_forecast_step" (
    "forecast_id" UUID NOT NULL,
    "start_date" DATE NOT NULL,
    "value" DECIMAL(65,30) NOT NULL,

    CONSTRAINT "index_forecast_step_pkey" PRIMARY KEY ("forecast_id","start_date")
);

-- CreateIndex
CREATE INDEX "index_forecast_owner_id_idx" ON "index_forecast"("owner_id");

-- CreateIndex
CREATE INDEX "simulation_forecast_id_idx" ON "simulation"("forecast_id");

-- AddForeignKey
ALTER TABLE "simulation" ADD CONSTRAINT "simulation_forecast_id_fkey" FOREIGN KEY ("forecast_id") REFERENCES "index_forecast"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "index_forecast_step" ADD CONSTRAINT "index_forecast_step_forecast_id_fkey" FOREIGN KEY ("forecast_id") REFERENCES "index_forecast"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
