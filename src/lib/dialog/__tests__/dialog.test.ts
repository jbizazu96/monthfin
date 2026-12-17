import {
  activateDialogHost,
  askYesNo,
  confirmDanger,
  currentDialogHost,
  deactivateDialogHost,
  newDialogHost,
  pendingDialogs,
  pressDialogButton,
  resetDialogs,
  shownDialogs,
  showNotice,
} from '..';

beforeEach(() => resetDialogs());

describe('dialogs', () => {
  it('shows one at a time, in order', () => {
    showNotice({ title: 'First' });
    showNotice({ title: 'Second', tone: 'warning' });
    expect(pendingDialogs().map((d) => d.title)).toEqual(['First', 'Second']);
    pressDialogButton('OK');
    expect(pendingDialogs().map((d) => d.title)).toEqual(['Second']);
    expect(shownDialogs()).toHaveLength(2);
  });

  it('a danger dialog has a red Delete (or another label) and Cancel', () => {
    const onConfirm = jest.fn();
    const onCancel = jest.fn();
    confirmDanger({ title: 'Delete this?', onConfirm, onCancel });
    expect(pendingDialogs()[0]).toMatchObject({
      tone: 'danger',
      confirm: { label: 'Delete' },
      cancel: { label: 'Cancel' },
      dismissible: true,
    });
    pressDialogButton('Cancel');
    expect(onCancel).toHaveBeenCalled();
    confirmDanger({ title: 'Stop it?', confirmLabel: 'Stop it', onConfirm });
    pressDialogButton('Stop it');
    expect(onConfirm).toHaveBeenCalled();
  });

  it('Save ...? must be answered YES or NO', () => {
    const onYes = jest.fn();
    const onNo = jest.fn();
    askYesNo({ title: 'Save your changes?', onYes, onNo });
    expect(pendingDialogs()[0]).toMatchObject({ tone: 'question', dismissible: false });
    expect(() => pressDialogButton('Maybe')).toThrow();
    pressDialogButton('NO');
    expect(onNo).toHaveBeenCalled();
    expect(onYes).not.toHaveBeenCalled();
    expect(() => pressDialogButton('YES')).toThrow('No dialog is showing');
  });

  it('the top host shows it: the newest screen or sheet, the root only as a fallback', () => {
    const root = newDialogHost();
    const screen = newDialogHost();
    const sheet = newDialogHost();
    activateDialogHost(screen);
    activateDialogHost(root, true); // mounts last, still stays below
    expect(currentDialogHost()).toBe(screen);
    activateDialogHost(sheet);
    expect(currentDialogHost()).toBe(sheet);
    deactivateDialogHost(sheet);
    expect(currentDialogHost()).toBe(screen);
    deactivateDialogHost(screen);
    expect(currentDialogHost()).toBe(root);
    deactivateDialogHost(root);
    expect(currentDialogHost()).toBeNull();
  });
});
