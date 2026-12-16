import type React from 'react';
import { createContext, useContext } from 'react';
import { createPortal } from 'react-dom';

/*
 * The registration drawer keeps every step's main buttons (Send OTP, Verify, Continue, Start visit…)
 * in its bottom bar, beside Cancel, so they are always in the same place. Each step still owns its
 * buttons and their logic: it wraps them in <FooterActions>, and they are rendered into the bar.
 */

export const FooterSlotContext = createContext<HTMLElement | null>(null);

export const FooterActions: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const slot = useContext(FooterSlotContext);
  // Before the bar has mounted (first paint) the buttons wait for it rather than flash inline.
  return slot ? createPortal(children, slot) : null;
};
