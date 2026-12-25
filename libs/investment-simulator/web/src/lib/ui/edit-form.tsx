import type { ComponentProps, MouseEvent } from 'react';

type EditFormProps = Omit<ComponentProps<'form'>, 'noValidate' | 'onMouseDown'>;

// Fields are validated when they lose focus, and an error that appears or
// disappears moves what is below it. A button that took the focus when pressed
// could move away before the release, and the click would be lost.
function keepFocusInField(event: MouseEvent<HTMLFormElement>) {
  const pressed = (event.target as Element).closest('button, a');
  if (
    pressed &&
    // Popups are portals: their events reach the form, but they are outside it.
    event.currentTarget.contains(pressed) &&
    // Selects and calendars take the focus to their popup.
    !pressed.hasAttribute('aria-haspopup')
  ) {
    event.preventDefault();
  }
}

export function EditForm(props: EditFormProps) {
  return <form noValidate {...props} onMouseDown={keepFocusInField} />;
}
