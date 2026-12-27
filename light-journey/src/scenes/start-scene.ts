interface StartActions {
  resume(): void;
  restartJourney(): void;
}

export function bindStartScene(actions: StartActions) {
  const dialog = document.querySelector<HTMLDialogElement>('#start-menu')!;
  document.querySelector<HTMLButtonElement>('#continue-game')!.onclick = actions.resume;
  document.querySelector<HTMLButtonElement>('#start-new')!.onclick = actions.restartJourney;
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    actions.resume();
  });
  return {
    show() { if (!dialog.open) dialog.showModal(); },
    close() { if (dialog.open) dialog.close(); },
  };
}
