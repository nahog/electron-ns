/**
 * Accessibility Hooks
 * React hooks for accessibility features
 */

import { useEffect, useRef, useCallback, useState } from 'react';
import {
  FocusTrap,
  KeyboardNavigationDetector,
  LiveRegionAnnouncer,
  handleKeyboardNavigation,
  getFocusableElements,
  KeyboardNavigationOptions
} from '../utils/keyboard-navigation';

/**
 * Hook for managing focus traps
 */
export function useFocusTrap(isActive: boolean, options?: KeyboardNavigationOptions) {
  const containerRef = useRef<HTMLElement>(null);
  const focusTrapRef = useRef<FocusTrap | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    if (isActive) {
      focusTrapRef.current = new FocusTrap(containerRef.current, options);
      focusTrapRef.current.activate();
    } else {
      focusTrapRef.current?.deactivate();
      focusTrapRef.current = null;
    }

    return () => {
      focusTrapRef.current?.destroy();
      focusTrapRef.current = null;
    };
  }, [isActive, options]);

  return containerRef;
}

/**
 * Hook for keyboard navigation within a container
 */
export function useKeyboardNavigation(options?: KeyboardNavigationOptions) {
  const containerRef = useRef<HTMLElement>(null);

  const handleKeyDown = useCallback((event: KeyboardEvent) => {
    if (!containerRef.current) return;
    
    const handled = handleKeyboardNavigation(event, containerRef.current, options);
    if (handled) {
      event.preventDefault();
    }
  }, [options]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    container.addEventListener('keydown', handleKeyDown);
    return () => {
      container.removeEventListener('keydown', handleKeyDown);
    };
  }, [handleKeyDown]);

  return containerRef;
}

/**
 * Hook for detecting keyboard navigation mode
 */
export function useKeyboardDetection() {
  const [isKeyboardUser, setIsKeyboardUser] = useState(false);
  const detectorRef = useRef<KeyboardNavigationDetector | null>(null);

  useEffect(() => {
    detectorRef.current = new KeyboardNavigationDetector();
    
    const handleChange = (isKeyboard: boolean) => {
      setIsKeyboardUser(isKeyboard);
    };

    detectorRef.current.addListener(handleChange);
    setIsKeyboardUser(detectorRef.current.getIsKeyboardUser());

    return () => {
      detectorRef.current?.removeListener(handleChange);
      detectorRef.current?.destroy();
    };
  }, []);

  return isKeyboardUser;
}

/**
 * Hook for live region announcements
 */
export function useLiveRegion() {
  const announcerRef = useRef<LiveRegionAnnouncer | null>(null);

  useEffect(() => {
    announcerRef.current = new LiveRegionAnnouncer();
    
    return () => {
      announcerRef.current?.destroy();
    };
  }, []);

  const announce = useCallback((message: string, priority: 'polite' | 'assertive' = 'polite') => {
    announcerRef.current?.announce(message, priority);
  }, []);

  return announce;
}

/**
 * Hook for managing ARIA attributes
 */
export function useAriaAttributes(initialAttributes: Record<string, string | boolean | number> = {}) {
  const [attributes, setAttributes] = useState(initialAttributes);

  const updateAttribute = useCallback((name: string, value: string | boolean | number) => {
    setAttributes(prev => ({ ...prev, [name]: value }));
  }, []);

  const removeAttribute = useCallback((name: string) => {
    setAttributes(prev => {
      const { [name]: removed, ...rest } = prev;
      return rest;
    });
  }, []);

  const getAriaProps = useCallback(() => {
    const ariaProps: Record<string, string> = {};
    
    Object.entries(attributes).forEach(([key, value]) => {
      const ariaKey = key.startsWith('aria-') ? key : `aria-${key}`;
      ariaProps[ariaKey] = String(value);
    });

    return ariaProps;
  }, [attributes]);

  return {
    attributes,
    updateAttribute,
    removeAttribute,
    getAriaProps
  };
}

/**
 * Hook for managing focus restoration
 */
export function useFocusRestore() {
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const saveFocus = useCallback(() => {
    previousFocusRef.current = document.activeElement as HTMLElement;
  }, []);

  const restoreFocus = useCallback(() => {
    if (previousFocusRef.current) {
      previousFocusRef.current.focus();
      previousFocusRef.current = null;
    }
  }, []);

  return { saveFocus, restoreFocus };
}

/**
 * Hook for managing roving tabindex
 */
export function useRovingTabindex(items: HTMLElement[], activeIndex: number = 0) {
  useEffect(() => {
    items.forEach((item, index) => {
      if (item) {
        item.tabIndex = index === activeIndex ? 0 : -1;
      }
    });
  }, [items, activeIndex]);

  const setActiveIndex = useCallback((newIndex: number) => {
    if (newIndex >= 0 && newIndex < items.length) {
      items.forEach((item, index) => {
        if (item) {
          item.tabIndex = index === newIndex ? 0 : -1;
        }
      });
      
      if (items[newIndex]) {
        items[newIndex].focus();
      }
    }
  }, [items]);

  return setActiveIndex;
}

/**
 * Hook for accessible form validation
 */
export function useAccessibleForm() {
  const announce = useLiveRegion();

  const announceError = useCallback((fieldName: string, error: string) => {
    announce(`Error in ${fieldName}: ${error}`, 'assertive');
  }, [announce]);

  const announceSuccess = useCallback((message: string) => {
    announce(message, 'polite');
  }, [announce]);

  const getFieldProps = useCallback((
    fieldName: string,
    isRequired: boolean = false,
    error?: string,
    helpText?: string
  ) => {
    const fieldId = `field-${fieldName.toLowerCase().replace(/\s+/g, '-')}`;
    const errorId = error ? `${fieldId}-error` : undefined;
    const helpId = helpText ? `${fieldId}-help` : undefined;

    const describedBy = [errorId, helpId].filter(Boolean).join(' ');

    return {
      id: fieldId,
      'aria-required': isRequired,
      'aria-invalid': !!error,
      'aria-describedby': describedBy || undefined,
      errorId,
      helpId
    };
  }, []);

  return {
    announceError,
    announceSuccess,
    getFieldProps
  };
}

/**
 * Hook for accessible loading states
 */
export function useAccessibleLoading(isLoading: boolean, loadingMessage: string = 'Loading...') {
  const announce = useLiveRegion();

  useEffect(() => {
    if (isLoading) {
      announce(loadingMessage, 'polite');
    }
  }, [isLoading, loadingMessage, announce]);

  const getLoadingProps = useCallback(() => ({
    'aria-busy': isLoading,
    'aria-live': 'polite' as const,
    'aria-atomic': true
  }), [isLoading]);

  return getLoadingProps;
}

/**
 * Hook for accessible modal dialogs
 */
export function useAccessibleModal(isOpen: boolean, titleId?: string) {
  const modalRef = useFocusTrap(isOpen);
  const { saveFocus, restoreFocus } = useFocusRestore();

  useEffect(() => {
    if (isOpen) {
      saveFocus();
      document.body.style.overflow = 'hidden';
    } else {
      restoreFocus();
      document.body.style.overflow = '';
    }

    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen, saveFocus, restoreFocus]);

  const getModalProps = useCallback(() => ({
    ref: modalRef,
    role: 'dialog',
    'aria-modal': true,
    'aria-labelledby': titleId,
    tabIndex: -1
  }), [modalRef, titleId]);

  const getOverlayProps = useCallback(() => ({
    'aria-hidden': true
  }), []);

  return {
    getModalProps,
    getOverlayProps
  };
}

/**
 * Hook for accessible tabs
 */
export function useAccessibleTabs(tabCount: number, initialActiveTab: number = 0) {
  const [activeTab, setActiveTab] = useState(initialActiveTab);
  const tabRefs = useRef<HTMLElement[]>([]);

  const getTabProps = useCallback((index: number) => ({
    ref: (el: HTMLElement) => {
      tabRefs.current[index] = el;
    },
    role: 'tab',
    'aria-selected': index === activeTab,
    'aria-controls': `tabpanel-${index}`,
    id: `tab-${index}`,
    tabIndex: index === activeTab ? 0 : -1,
    onClick: () => setActiveTab(index),
    onKeyDown: (event: React.KeyboardEvent) => {
      switch (event.key) {
        case 'ArrowLeft':
          event.preventDefault();
          setActiveTab(prev => prev > 0 ? prev - 1 : tabCount - 1);
          break;
        case 'ArrowRight':
          event.preventDefault();
          setActiveTab(prev => prev < tabCount - 1 ? prev + 1 : 0);
          break;
        case 'Home':
          event.preventDefault();
          setActiveTab(0);
          break;
        case 'End':
          event.preventDefault();
          setActiveTab(tabCount - 1);
          break;
      }
    }
  }), [activeTab, tabCount]);

  const getTabPanelProps = useCallback((index: number) => ({
    role: 'tabpanel',
    'aria-labelledby': `tab-${index}`,
    id: `tabpanel-${index}`,
    tabIndex: 0,
    hidden: index !== activeTab
  }), [activeTab]);

  const getTabListProps = useCallback(() => ({
    role: 'tablist'
  }), []);

  useEffect(() => {
    if (tabRefs.current[activeTab]) {
      tabRefs.current[activeTab].focus();
    }
  }, [activeTab]);

  return {
    activeTab,
    setActiveTab,
    getTabProps,
    getTabPanelProps,
    getTabListProps
  };
}