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
  children: React.ReactNode;
}

/*
 * The registration panel's confirmations (create, sync, update in the EMR). Rendered at the top of
 * the page rather than inside the panel: inside, the panel's scroll area painted its scrollbar over
 * the popup. Small buttons on the right, like the other popups in the app.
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
      size="sm"
      onClose={close}
      className={styles.modal}
      containerClassName={styles.container}
      preventCloseOnClickOutside={busy}
    >
      <ModalHeader title={title} label={label} closeModal={close} />
      <ModalBody className={styles.body}>{children}</ModalBody>
      <div className={styles.footer}>
        <Button kind="secondary" size="sm" onClick={close} disabled={busy}>
          Cancel
        </Button>
        <Button
          kind="primary"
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
