import { Link } from 'react-router';
import type { EconomicIndex } from '../../offers/models/offer-terms';
import { IndexIcon } from '../../ui/icons';
import { PageLabel } from '../../ui/page-label';

/** Where a forecast lives: the page of its index, once it is known. */
export function IndexPageLabel({
  index,
}: {
  readonly index: EconomicIndex | undefined;
}) {
  return (
    <PageLabel icon={IndexIcon}>
      <nav aria-label="Você está em" className="flex items-center gap-2">
        <Link to="/indices" className="text-accent">
          Índices
        </Link>
        {index && (
          <>
            <span aria-hidden="true">›</span>
            <Link to={`/indices/${index}`} className="text-accent">
              {index}
            </Link>
          </>
        )}
      </nav>
    </PageLabel>
  );
}
