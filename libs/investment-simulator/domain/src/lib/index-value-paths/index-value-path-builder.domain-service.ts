import type { Curve } from '../curves/curve.aggregate';
import { IndexValuePath } from './index-value-path.vo';

// Says which values a calculation reads, from the aggregates that hold them.
export class IndexValuePathBuilder {
  static followingMarket(curve: Curve): IndexValuePath {
    return IndexValuePath.of({
      index: curve.index,
      published: curve.intervals,
      expected: curve.forecast?.intervals ?? [],
    });
  }
}
