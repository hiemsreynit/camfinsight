// Small helpers shared by the forms of every feature.

/** Focuses the first control whose `name` has an error, in form order (`forms.md`) */
export function focusFirstInvalid(form: HTMLFormElement, errors: Record<string, unknown>) {
  const names = Object.keys(errors).filter((name) => errors[name]);
  for (const control of Array.from(form.elements)) {
    const name = (control as HTMLInputElement).name;
    if (name && names.includes(name) && control instanceof HTMLElement) {
      control.focus();
      return;
    }
  }
}
