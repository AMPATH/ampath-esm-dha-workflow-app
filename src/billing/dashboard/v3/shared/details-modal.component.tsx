import React from 'react';
import { createPortal } from 'react-dom';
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
  /** Viewing a document (PDF / image): nearly the whole window, above the nav bar. */
  documentPreview?: boolean;
  children: React.ReactNode;
}

/** The bill drawer's popups share this frame: one fixed size (content scrolls inside), opened just
    below the nav bar, ✕ top right, small Close bottom right. Used by Invoice lines, Payer preview,
    Invoice preview and Receipt preview so they all look and size the same.
    `documentPreview` is for viewing a file: a PDF needs height far more than the other popups, so
    it takes nearly the whole window (narrower than full width, so the dimmed EMR stays visible at
    the sides). It renders on <body>: opened from a workspace it would otherwise sit in a lower
    stacking layer than the nav bar, which would cover its top. */
const DetailsModal: React.FC<DetailsModalProps> = ({
  open,
  onClose,
  title,
  label,
  className,
  bodyClassName,
  actions,
  footerNote,
  documentPreview = false,
  children,
}) => {
  const modal = (
    <ComposedModal
      open={open}
      size="lg"
      onClose={onClose}
      className={[styles.modal, documentPreview && styles.documentModal, className].filter(Boolean).join(' ')}
      preventCloseOnClickOutside={false}
      containerClassName={styles.container}
    >
      <ModalHeader title={title} label={label} closeModal={onClose} />
      <ModalBody
        className={[styles.body, documentPreview && styles.documentBody, bodyClassName].filter(Boolean).join(' ')}
      >
        {children}
      </ModalBody>
      <ModalFooter className={styles.footer}>
        {footerNote && <span className={styles.footerNote}>{footerNote}</span>}
        {actions}
        {/* Close is always the last button, on the far right */}
        <Button kind="secondary" size="sm" onClick={onClose}>
          Close
        </Button>
      </ModalFooter>
    </ComposedModal>
  );

  return documentPreview ? createPortal(modal, document.body) : modal;
};

export default DetailsModal;
