import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { SelectField, type SelectOption } from './select-field';

const CDI: SelectOption[] = [
  { value: 'cdi-market', label: 'Do mercado' },
  { value: 'cdi-own', label: 'Queda lenta' },
];
const IPCA: SelectOption[] = [
  { value: 'ipca-market', label: 'Do mercado' },
  { value: 'ipca-own', label: 'Inflação alta' },
];

function setUp(value: string) {
  const onValueChange = vi.fn();
  const field = (options: SelectOption[], chosen: string) => (
    <SelectField
      id="forecast"
      aria-describedby={undefined}
      aria-invalid={false}
      placeholder="Escolha"
      options={options}
      value={chosen}
      onValueChange={onValueChange}
    />
  );
  const { rerender } = render(field(CDI, value));
  const trigger = () => screen.getByRole('combobox');
  const settle = () => act(() => new Promise((done) => setTimeout(done, 20)));

  return {
    onValueChange,
    trigger,
    show: async (options: SelectOption[], chosen: string) => {
      rerender(field(options, chosen));
      await settle();
    },
    openAndClose: async () => {
      fireEvent.mouseDown(trigger());
      await settle();
      expect(screen.getAllByRole('option')).toHaveLength(2);
      fireEvent.keyDown(document.activeElement ?? trigger(), { key: 'Escape' });
      await settle();
    },
    open: async () => {
      fireEvent.mouseDown(trigger());
      await settle();
    },
    settle,
  };
}

describe('SelectField', () => {
  afterEach(cleanup);

  it('reports nothing when its options and value change after it was opened', async () => {
    const select = setUp('cdi-market');
    await select.openAndClose();

    await select.show(IPCA, 'ipca-market');

    expect(select.onValueChange).not.toHaveBeenCalled();
  });

  it('does not return to its first value when that value is offered again', async () => {
    const select = setUp('cdi-own');
    await select.openAndClose();
    await select.show(IPCA, 'ipca-market');
    select.onValueChange.mockClear();

    await select.show(CDI, 'cdi-market');

    expect(select.onValueChange).not.toHaveBeenCalled();
  });

  it('still takes a choice typed on the closed field, also with new options', async () => {
    const select = setUp('cdi-market');
    await select.openAndClose();
    await select.show(IPCA, 'ipca-market');
    select.onValueChange.mockClear();

    fireEvent.keyDown(select.trigger(), { key: 'I' });
    await select.settle();

    expect(select.onValueChange).toHaveBeenCalledExactlyOnceWith('ipca-own');
  });

  it('keeps an open list open when an option arrives', async () => {
    const select = setUp('cdi-own');
    await select.open();
    const list = screen.getByRole('listbox');

    await select.show(
      [...CDI, { value: 'cdi-new', label: 'De outra aba' }],
      'cdi-own',
    );

    expect(screen.getByRole('listbox')).toBe(list);
    expect(screen.getAllByRole('option')).toHaveLength(3);
    expect(select.onValueChange).not.toHaveBeenCalled();
  });
});
