import React from 'react';
import { Button, ComposedModal, ModalBody, ModalFooter, ModalHeader } from '@carbon/react';
import styles from './details-modal.scss';

interface DetailsModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Small line above the title, e.g. the invoice number. */
  label?: string;
  /** Extra class on the outer modal (e.g. to lift it above another layer). */
  className?: string;
  bodyClassName?: string;
  /** Buttons shown after Close, e.g. Print or Download. */
  actions?: React.ReactNode;
  /** Short note on the left of the footer. */
  footerNote?: React.ReactNode;
  children: React.ReactNode;
}

/** The bill drawer's popups share this frame: one fixed size (content scrolls inside), opened just
    below the nav bar, ✕ top right, small Close bottom right. Used by Invoice lines, Payer preview,
    Invoice preview and Receipt preview so they all look and size the same. */
const DetailsModal: React.FC<DetailsModalProps> = ({
  open,
  onClose,
  title,
  label,
  className,
  bodyClassName,
  actions,
  footerNote,
  children,
}) => (
  <ComposedModal
    open={open}
    size="lg"
    onClose={onClose}
    className={[styles.modal, className].filter(Boolean).join(' ')}
    preventCloseOnClickOutside={false}
    containerClassName={styles.container}
  >
    <ModalHeader title={title} label={label} closeModal={onClose} />
    <ModalBody className={[styles.body, bodyClassName].filter(Boolean).join(' ')}>{children}</ModalBody>
    <ModalFooter className={styles.footer}>
      {footerNote && <span className={styles.footerNote}>{footerNote}</span>}
      <Button kind="secondary" size="sm" onClick={onClose}>
        Close
      </Button>
      {actions}
    </ModalFooter>
  </ComposedModal>
);

export default DetailsModal;
