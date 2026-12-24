-- AlterTable
ALTER TABLE "simulation" ADD COLUMN     "user_forecast_id" UUID;

-- CreateTable
CREATE TABLE "user_index_forecast" (
    "id" UUID NOT NULL,
    "owner_id" TEXT NOT NULL,
    "index" "economic_index" NOT NULL,
    "name" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "values_revision" INTEGER NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "user_index_forecast_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_index_forecast_step" (
    "user_forecast_id" UUID NOT NULL,
    "start_date" DATE NOT NULL,
    "value" DECIMAL(65,30) NOT NULL,

    CONSTRAINT "user_index_forecast_step_pkey" PRIMARY KEY ("user_forecast_id","start_date")
);

-- CreateIndex
CREATE INDEX "user_index_forecast_owner_id_idx" ON "user_index_forecast"("owner_id");

-- CreateIndex
CREATE INDEX "simulation_user_forecast_id_idx" ON "simulation"("user_forecast_id");

-- AddForeignKey
ALTER TABLE "simulation" ADD CONSTRAINT "simulation_user_forecast_id_fkey" FOREIGN KEY ("user_forecast_id") REFERENCES "user_index_forecast"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "user_index_forecast_step" ADD CONSTRAINT "user_index_forecast_step_user_forecast_id_fkey" FOREIGN KEY ("user_forecast_id") REFERENCES "user_index_forecast"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
