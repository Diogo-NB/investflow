import { Link } from 'react-router';
import { useMarketCurveId } from '../../curves/feature/use-market-curve';
import type { EconomicIndex } from '../../offers/models/offer-terms';
import { CurveIcon } from '../../ui/icons';
import { PageLabel } from '../../ui/page-label';

/** Where a forecast lives: the page of its index, once it is known. */
export function IndexPageLabel({
  index,
}: {
  readonly index: EconomicIndex | undefined;
}) {
  const curveId = useMarketCurveId(index);
  return (
    <PageLabel icon={CurveIcon}>
      <nav aria-label="Você está em" className="flex items-center gap-2">
        <Link to="/curvas" className="text-accent">
          Curvas
        </Link>
        {index && (
          <>
            <span aria-hidden="true">›</span>
            <Link
              to={curveId ? `/curvas/${curveId}` : '/curvas'}
              className="text-accent"
            >
              {index}
            </Link>
          </>
        )}
      </nav>
    </PageLabel>
  );
}
