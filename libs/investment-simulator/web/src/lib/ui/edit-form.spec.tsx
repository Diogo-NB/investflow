import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createPortal } from 'react-dom';
import { EditForm } from './edit-form';

describe('EditForm', () => {
  afterEach(cleanup);

  // fireEvent answers false when the press was prevented, so the focus stays.
  const takesFocus = (name: string) =>
    fireEvent.mouseDown(screen.getByText(name));

  it('keeps the focus in the field while its own buttons and links are pressed', () => {
    render(
      <EditForm>
        <button type="submit">
          <span>Salvar</span>
        </button>
        <a href="/ofertas">Cancelar</a>
      </EditForm>,
    );

    expect(takesFocus('Salvar')).toBe(false);
    expect(takesFocus('Cancelar')).toBe(false);
  });

  it('lets fields, buttons that open a popup, and popups take the focus', () => {
    render(
      <EditForm>
        <label>
          Nome
          <input placeholder="nome" />
        </label>
        <button type="button" aria-haspopup="listbox">
          Índice
        </button>
        {createPortal(
          <button type="button">Próximo mês</button>,
          document.body,
        )}
      </EditForm>,
    );

    expect(fireEvent.mouseDown(screen.getByPlaceholderText('nome'))).toBe(true);
    expect(takesFocus('Índice')).toBe(true);
    expect(takesFocus('Próximo mês')).toBe(true);
  });
});
