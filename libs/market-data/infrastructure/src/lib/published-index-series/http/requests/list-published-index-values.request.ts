import { IsCalendarDate } from '@investflow/shared-infrastructure';
import { Type } from 'class-transformer';
import { IsIn, IsInt, Max, Min } from 'class-validator';
import { ListPublishedIndexValuesQuery } from '../../queries/list-published-index-values.query-handler';
import {
  PUBLISHED_INDEXES,
  type PublishedIndexCode,
} from '../../queries/published-index-projection';

export class ListPublishedIndexValuesRequest
  implements ListPublishedIndexValuesQuery
{
  @IsIn(PUBLISHED_INDEXES)
  index!: PublishedIndexCode;

  @IsCalendarDate()
  startDate!: string;

  @IsCalendarDate()
  endDate!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(21474836)
  page = 1;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize = 20;
}
