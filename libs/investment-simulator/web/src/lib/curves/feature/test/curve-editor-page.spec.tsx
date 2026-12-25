import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { Toast } from '@base-ui/react/toast';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { acceptedYears } from '../../../business-calendar/business-calendar';
import { todayInSaoPaulo } from '../../../dates/calendar-date';
import { InvestmentSimulatorDepsContext } from '../../../routes/investment-simulator-deps';
import { fakeApi } from '../../../testing/simulator-harness';
import { CurveEditorPage } from '../curve-editor-page';

// The page guards unsaved edits with useBlocker, which needs a data router.
function renderNewCurve() {
  const { fromYear, toYear } = acceptedYears(todayInSaoPaulo());
  const { fetch } = fakeApi({
    'GET /api/investment-simulator/curves': [],
    [`GET /api/investment-simulator/business-calendar?fromYear=${fromYear}&toYear=${toYear}`]:
      { fromYear, toYear, holidays: [] },
  });
  const router = createMemoryRouter(
    [{ path: '/curvas/nova', element: <CurveEditorPage /> }],
    { initialEntries: ['/curvas/nova'] },
  );
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <InvestmentSimulatorDepsContext
        value={{ fetch, toasts: Toast.createToastManager() }}
      >
        <RouterProvider router={router} />
      </InvestmentSimulatorDepsContext>
    </QueryClientProvider>,
  );
}

describe('CurveEditorPage', () => {
  afterEach(cleanup);

  it('clears the missing index as soon as one is chosen', async () => {
    renderNewCurve();
    const index = await screen.findByRole('combobox', { name: 'Índice' });
    // Opening the list takes the focus from the empty field, which validates it.
    fireEvent.blur(index);
    await screen.findByText('Escolha o índice.');
    fireEvent.mouseDown(index);
    await screen.findAllByRole('option');

    fireEvent.keyDown(document.activeElement ?? index, { key: 'Enter' });

    await waitFor(() => expect(index.textContent).toContain('CDI'));
    expect(screen.queryByText('Escolha o índice.')).toBeNull();
  });
});
