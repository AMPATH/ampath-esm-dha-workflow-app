import React from 'react';
import { createPortal } from 'react-dom';
import { Button, ComposedModal, InlineLoading, ModalBody, ModalHeader } from '@carbon/react';
import styles from './confirm-modal.scss';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  /** Small line above the title. */
  label?: string;
  confirmText: string;
  /** Shown with a spinner on the confirm button while the action runs. */
  busyText?: string;
  busy?: boolean;
  confirmDisabled?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  cancelText?: string;
  /** 'md' for a form with more to fill in (the default 'sm' suits a short confirmation). */
  size?: 'sm' | 'md';
  /** Red confirm button, for actions that can't be undone (closing a claim). */
  danger?: boolean;
  children: React.ReactNode;
}

/*
 * The app's standard popup: label and title, the content, then small Cancel and confirm buttons on
 * the right, with a spinner on the confirm button while the action runs. Used by the registration
 * panel (create, sync, update in the EMR) and the claim's Close and Submit popups.
 *
 * Rendered at the top of the page rather than where it is used: inside a side drawer, the drawer's
 * scroll area painted its scrollbar over the popup.
 */
const ConfirmModal: React.FC<ConfirmModalProps> = ({
  open,
  title,
  label,
  confirmText,
  busyText,
  busy = false,
  confirmDisabled = false,
  onConfirm,
  onCancel,
  cancelText = 'Cancel',
  size = 'sm',
  danger = false,
  children,
}) => {
  const close = () => {
    if (!busy) {
      onCancel();
    }
  };

  return createPortal(
    <ComposedModal
      open={open}
      size={size}
      onClose={close}
      className={styles.modal}
      containerClassName={`${styles.container} ${size === 'md' ? styles.containerMd : ''}`}
      preventCloseOnClickOutside={busy}
    >
      <ModalHeader title={title} label={label} closeModal={close} />
      <ModalBody className={styles.body}>{children}</ModalBody>
      <div className={styles.footer}>
        <Button kind="secondary" size="sm" onClick={close} disabled={busy}>
          {cancelText}
        </Button>
        <Button
          kind={danger ? 'danger' : 'primary'}
          size="sm"
          className={busy ? styles.busyButton : undefined}
          onClick={onConfirm}
          disabled={busy || confirmDisabled}
          aria-busy={busy}
        >
          {busy ? <InlineLoading description={busyText ?? confirmText} /> : confirmText}
        </Button>
      </div>
    </ComposedModal>,
    document.body,
  );
};

export default ConfirmModal;
