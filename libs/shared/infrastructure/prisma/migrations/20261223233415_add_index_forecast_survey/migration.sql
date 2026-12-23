-- CreateTable
CREATE TABLE "index_forecast_survey" (
    "id" UUID NOT NULL,
    "index" "published_index" NOT NULL,
    "survey_date" DATE NOT NULL,

    CONSTRAINT "index_forecast_survey_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "index_forecast_median" (
    "survey_id" UUID NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "value" DECIMAL(65,30) NOT NULL,

    CONSTRAINT "index_forecast_median_pkey" PRIMARY KEY ("survey_id","start_date","end_date")
);

-- CreateIndex
CREATE UNIQUE INDEX "index_forecast_survey_index_survey_date_key" ON "index_forecast_survey"("index", "survey_date");

-- AddForeignKey
ALTER TABLE "index_forecast_median" ADD CONSTRAINT "index_forecast_median_survey_id_fkey" FOREIGN KEY ("survey_id") REFERENCES "index_forecast_survey"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
