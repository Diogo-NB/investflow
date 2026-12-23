import {
  AggregateRoot,
  CalendarDate,
  generateUuid,
  Result,
  UtcInstant,
} from '@investflow/shared-domain';
import { ForecastIndex } from './forecast-index.type';
import { ForecastMedian } from './forecast-median.vo';
import { IndexForecastSurveyEmptyError } from './index-forecast-survey.error';
import { IndexForecastSurveyImported } from './index-forecast-survey.events';

export interface IndexForecastSurveyProps {
  readonly index: ForecastIndex;
  readonly surveyDate: CalendarDate;
  readonly medians: readonly ForecastMedian[];
}

// What the market expected of an index on one date. It never changes: a newer
// survey is another one.
export class IndexForecastSurvey extends AggregateRoot {
  private constructor(
    id: string,
    private readonly props: IndexForecastSurveyProps,
  ) {
    super(id);
  }

  static create(
    props: IndexForecastSurveyProps,
    occurredAt: UtcInstant,
  ): Result<IndexForecastSurvey, IndexForecastSurveyEmptyError> {
    const { index, surveyDate, medians } = props;
    if (medians.length === 0) {
      return Result.err(new IndexForecastSurveyEmptyError(index, surveyDate));
    }
    const survey = new IndexForecastSurvey(generateUuid(), {
      index,
      surveyDate,
      medians: [...medians],
    });
    return Result.ok(
      survey.apply(
        new IndexForecastSurveyImported(
          survey.id,
          index,
          surveyDate,
          medians,
          occurredAt,
        ),
      ),
    );
  }

  static reconstitute({
    id,
    ...props
  }: IndexForecastSurveyProps & { readonly id: string }): IndexForecastSurvey {
    return new IndexForecastSurvey(id, props);
  }

  get index(): ForecastIndex {
    return this.props.index;
  }

  get surveyDate(): CalendarDate {
    return this.props.surveyDate;
  }

  get medians(): readonly ForecastMedian[] {
    return [...this.props.medians];
  }
}
