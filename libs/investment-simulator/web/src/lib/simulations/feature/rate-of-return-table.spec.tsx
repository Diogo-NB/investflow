import { renderToString } from 'react-dom/server';
import { simulationResult } from '../../testing/simulator-fixtures';
import { RateOfReturnTable } from './rate-of-return-table';

it('renders a simulation that loses money', () => {
  const result = simulationResult();
  const loss = { annual: '-0.0123', monthly: '-0.001', forPeriod: '-0.02' };

  expect(() =>
    renderToString(
      <RateOfReturnTable
        result={{ ...result, net: { ...result.net, rateOfReturn: loss } }}
        annualReturnNote={null}
      />,
    ),
  ).not.toThrow();
});
