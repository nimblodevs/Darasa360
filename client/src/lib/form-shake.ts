import type { FormEvent } from 'react';
import { toast } from 'sonner';

export const FORM_SHAKE_CLASS = 'animate-form-shake';
const FORM_SHAKE_FALLBACK_MS = 450;

const activeCleanups = new WeakMap<HTMLFormElement, () => void>();
const pendingFrameDedupe = new WeakSet<HTMLFormElement>();
let globalListenerInstalled = false;

export function triggerFormShake(form: HTMLFormElement | null | undefined): void {
  if (!form || !form.isConnected) return;
  if (pendingFrameDedupe.has(form)) return;

  pendingFrameDedupe.add(form);
  queueMicrotask(() => {
    pendingFrameDedupe.delete(form);
  });

  activeCleanups.get(form)?.();

  form.classList.remove(FORM_SHAKE_CLASS);
  void form.offsetWidth;
  form.classList.add(FORM_SHAKE_CLASS);

  let timerId = 0;
  const cleanup = () => {
    form.classList.remove(FORM_SHAKE_CLASS);
    form.removeEventListener('animationend', onAnimationEnd);
    if (timerId) {
      window.clearTimeout(timerId);
    }
    if (activeCleanups.get(form) === cleanup) {
      activeCleanups.delete(form);
    }
  };

  const onAnimationEnd = (event: AnimationEvent) => {
    if (
      event.target === form &&
      (!event.animationName || event.animationName === 'form-shake')
    ) {
      cleanup();
    }
  };

  form.addEventListener('animationend', onAnimationEnd);
  timerId = window.setTimeout(cleanup, FORM_SHAKE_FALLBACK_MS);
  activeCleanups.set(form, cleanup);
}

export function failFormValidation(
  target: FormEvent<HTMLFormElement> | HTMLFormElement | null | undefined,
  message: string
): void {
  const form = target && 'currentTarget' in target ? target.currentTarget : target;
  triggerFormShake(form);
  toast.error(message);
}

export function initGlobalFormShake(): void {
  if (typeof document === 'undefined' || globalListenerInstalled) return;
  globalListenerInstalled = true;

  document.addEventListener(
    'invalid',
    (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      const form =
        'form' in target && target.form instanceof HTMLFormElement
          ? target.form
          : target.closest('form');
      triggerFormShake(form);
    },
    true
  );

  document.addEventListener(
    'submit',
    (event) => {
      const form = event.target;
      if (!(form instanceof HTMLFormElement)) return;
      setTimeout(() => {
        if (!form.isConnected) return;
        const hasError = form.querySelector(
          '[aria-invalid="true"], [data-error="true"], [data-slot="form-message"], [role="alert"]'
        );
        if (hasError) {
          triggerFormShake(form);
        }
      }, 0);
    },
    true
  );
}

if (typeof document !== 'undefined') {
  initGlobalFormShake();
}
