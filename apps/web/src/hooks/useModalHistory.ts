import { useEffect, useRef } from 'react';

interface ModalEntry {
  id: string;
  onClose: () => void;
  poppedByHistory: boolean;
}

const modalStack: ModalEntry[] = [];
let listenerAttached = false;
let pendingBackPops = 0;

function handlePopState() {
  if (pendingBackPops > 0) {
    pendingBackPops -= 1;
    return;
  }
  const top = modalStack[modalStack.length - 1];
  if (!top) return;
  top.poppedByHistory = true;
  modalStack.pop();
  top.onClose();
}

function ensureListener() {
  if (listenerAttached || typeof window === 'undefined') return;
  window.addEventListener('popstate', handlePopState);
  listenerAttached = true;
}

/**
 * Registers an open modal/lightbox on a LIFO history stack so pressing the
 * browser/mobile Back button closes the topmost modal instead of navigating back.
 */
export function useModalHistory(isOpen: boolean, onClose: () => void): void {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    ensureListener();

    const entry: ModalEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      onClose: () => onCloseRef.current(),
      poppedByHistory: false,
    };

    modalStack.push(entry);
    window.history.pushState({ __cvModal: entry.id }, '', window.location.href);

    return () => {
      const idx = modalStack.findIndex((m) => m.id === entry.id);
      if (idx !== -1) {
        modalStack.splice(idx, 1);
      }
      if (!entry.poppedByHistory && window.history.state?.__cvModal === entry.id) {
        pendingBackPops += 1;
        window.history.back();
      }
    };
  }, [isOpen]);
}
