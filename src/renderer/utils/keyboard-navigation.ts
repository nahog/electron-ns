/**
 * Keyboard Navigation Utilities
 * Comprehensive keyboard navigation support for accessibility
 */

export interface FocusableElement extends HTMLElement {
  focus(): void;
  blur(): void;
}

export interface KeyboardNavigationOptions {
  wrap?: boolean;
  skipDisabled?: boolean;
  includeHidden?: boolean;
  customSelector?: string;
}

/**
 * Get all focusable elements within a container
 */
export function getFocusableElements(
  container: HTMLElement,
  options: KeyboardNavigationOptions = {}
): FocusableElement[] {
  const {
    skipDisabled = true,
    includeHidden = false,
    customSelector = ''
  } = options;

  const defaultSelectors = [
    'button:not([disabled])',
    'input:not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    'a[href]',
    '[tabindex]:not([tabindex="-1"])',
    '[role="button"]:not([disabled])',
    '[role="tab"]:not([disabled])',
    '[role="menuitem"]:not([disabled])',
    '[role="option"]:not([disabled])',
    'details summary',
    'audio[controls]',
    'video[controls]'
  ];

  let selector = defaultSelectors.join(', ');
  
  if (customSelector) {
    selector += `, ${customSelector}`;
  }

  if (skipDisabled) {
    selector = selector.replace(/:not\(\[disabled\]\)/g, ':not([disabled]):not([aria-disabled="true"])');
  }

  const elements = Array.from(container.querySelectorAll(selector)) as FocusableElement[];

  return elements.filter(element => {
    // Skip hidden elements unless explicitly included
    if (!includeHidden) {
      const style = window.getComputedStyle(element);
      if (
        style.display === 'none' ||
        style.visibility === 'hidden' ||
        element.hasAttribute('hidden') ||
        element.getAttribute('aria-hidden') === 'true'
      ) {
        return false;
      }
    }

    // Check if element is actually focusable
    return element.offsetWidth > 0 && element.offsetHeight > 0;
  });
}

/**
 * Get the currently focused element
 */
export function getCurrentFocusedElement(): FocusableElement | null {
  return document.activeElement as FocusableElement | null;
}

/**
 * Focus the first focusable element in a container
 */
export function focusFirst(container: HTMLElement, options?: KeyboardNavigationOptions): boolean {
  const focusableElements = getFocusableElements(container, options);
  if (focusableElements.length > 0) {
    focusableElements[0].focus();
    return true;
  }
  return false;
}

/**
 * Focus the last focusable element in a container
 */
export function focusLast(container: HTMLElement, options?: KeyboardNavigationOptions): boolean {
  const focusableElements = getFocusableElements(container, options);
  if (focusableElements.length > 0) {
    focusableElements[focusableElements.length - 1].focus();
    return true;
  }
  return false;
}

/**
 * Focus the next focusable element
 */
export function focusNext(
  container: HTMLElement,
  currentElement?: FocusableElement,
  options: KeyboardNavigationOptions = {}
): boolean {
  const { wrap = true } = options;
  const focusableElements = getFocusableElements(container, options);
  
  if (focusableElements.length === 0) return false;

  const current = currentElement || getCurrentFocusedElement();
  if (!current) {
    focusableElements[0].focus();
    return true;
  }

  const currentIndex = focusableElements.indexOf(current);
  if (currentIndex === -1) {
    focusableElements[0].focus();
    return true;
  }

  const nextIndex = currentIndex + 1;
  if (nextIndex < focusableElements.length) {
    focusableElements[nextIndex].focus();
    return true;
  } else if (wrap) {
    focusableElements[0].focus();
    return true;
  }

  return false;
}

/**
 * Focus the previous focusable element
 */
export function focusPrevious(
  container: HTMLElement,
  currentElement?: FocusableElement,
  options: KeyboardNavigationOptions = {}
): boolean {
  const { wrap = true } = options;
  const focusableElements = getFocusableElements(container, options);
  
  if (focusableElements.length === 0) return false;

  const current = currentElement || getCurrentFocusedElement();
  if (!current) {
    focusableElements[focusableElements.length - 1].focus();
    return true;
  }

  const currentIndex = focusableElements.indexOf(current);
  if (currentIndex === -1) {
    focusableElements[focusableElements.length - 1].focus();
    return true;
  }

  const previousIndex = currentIndex - 1;
  if (previousIndex >= 0) {
    focusableElements[previousIndex].focus();
    return true;
  } else if (wrap) {
    focusableElements[focusableElements.length - 1].focus();
    return true;
  }

  return false;
}

/**
 * Create a focus trap within a container
 */
export class FocusTrap {
  private container: HTMLElement;
  private options: KeyboardNavigationOptions;
  private isActive: boolean = false;
  private previousFocus: FocusableElement | null = null;
  private handleKeyDown: (event: KeyboardEvent) => void;

  constructor(container: HTMLElement, options: KeyboardNavigationOptions = {}) {
    this.container = container;
    this.options = { wrap: true, ...options };
    
    this.handleKeyDown = (event: KeyboardEvent) => {
      if (!this.isActive) return;

      if (event.key === 'Tab') {
        event.preventDefault();
        
        if (event.shiftKey) {
          focusPrevious(this.container, undefined, this.options);
        } else {
          focusNext(this.container, undefined, this.options);
        }
      } else if (event.key === 'Escape') {
        this.deactivate();
      }
    };
  }

  activate(): void {
    if (this.isActive) return;

    this.previousFocus = getCurrentFocusedElement();
    this.isActive = true;
    this.container.classList.add('focus-trap-active');
    
    document.addEventListener('keydown', this.handleKeyDown);
    
    // Focus the first focusable element
    focusFirst(this.container, this.options);
  }

  deactivate(): void {
    if (!this.isActive) return;

    this.isActive = false;
    this.container.classList.remove('focus-trap-active');
    
    document.removeEventListener('keydown', this.handleKeyDown);
    
    // Restore previous focus
    if (this.previousFocus) {
      this.previousFocus.focus();
      this.previousFocus = null;
    }
  }

  destroy(): void {
    this.deactivate();
  }
}

/**
 * Keyboard event handler for common navigation patterns
 */
export function handleKeyboardNavigation(
  event: KeyboardEvent,
  container: HTMLElement,
  options: KeyboardNavigationOptions = {}
): boolean {
  const { key, shiftKey, ctrlKey, metaKey } = event;

  // Skip if modifier keys are pressed (except Shift for Tab)
  if ((ctrlKey || metaKey) && key !== 'Tab') return false;

  switch (key) {
    case 'Tab':
      if (shiftKey) {
        return focusPrevious(container, undefined, options);
      } else {
        return focusNext(container, undefined, options);
      }

    case 'ArrowDown':
    case 'ArrowRight':
      event.preventDefault();
      return focusNext(container, undefined, options);

    case 'ArrowUp':
    case 'ArrowLeft':
      event.preventDefault();
      return focusPrevious(container, undefined, options);

    case 'Home':
      event.preventDefault();
      return focusFirst(container, options);

    case 'End':
      event.preventDefault();
      return focusLast(container, options);

    default:
      return false;
  }
}

/**
 * Detect if user is navigating with keyboard
 */
export class KeyboardNavigationDetector {
  private isKeyboardUser: boolean = false;
  private listeners: ((isKeyboardUser: boolean) => void)[] = [];

  constructor() {
    this.handleKeyDown = this.handleKeyDown.bind(this);
    this.handleMouseDown = this.handleMouseDown.bind(this);
    this.handlePointerDown = this.handlePointerDown.bind(this);

    document.addEventListener('keydown', this.handleKeyDown);
    document.addEventListener('mousedown', this.handleMouseDown);
    document.addEventListener('pointerdown', this.handlePointerDown);
  }

  private handleKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Tab' || event.key.startsWith('Arrow')) {
      this.setKeyboardUser(true);
    }
  }

  private handleMouseDown(): void {
    this.setKeyboardUser(false);
  }

  private handlePointerDown(event: PointerEvent): void {
    if (event.pointerType === 'mouse') {
      this.setKeyboardUser(false);
    }
  }

  private setKeyboardUser(isKeyboardUser: boolean): void {
    if (this.isKeyboardUser !== isKeyboardUser) {
      this.isKeyboardUser = isKeyboardUser;
      
      // Update body class for CSS targeting
      if (isKeyboardUser) {
        document.body.classList.add('keyboard-user');
        document.body.classList.remove('mouse-user');
      } else {
        document.body.classList.add('mouse-user');
        document.body.classList.remove('keyboard-user');
      }

      // Notify listeners
      this.listeners.forEach(listener => listener(isKeyboardUser));
    }
  }

  getIsKeyboardUser(): boolean {
    return this.isKeyboardUser;
  }

  addListener(listener: (isKeyboardUser: boolean) => void): void {
    this.listeners.push(listener);
  }

  removeListener(listener: (isKeyboardUser: boolean) => void): void {
    const index = this.listeners.indexOf(listener);
    if (index > -1) {
      this.listeners.splice(index, 1);
    }
  }

  destroy(): void {
    document.removeEventListener('keydown', this.handleKeyDown);
    document.removeEventListener('mousedown', this.handleMouseDown);
    document.removeEventListener('pointerdown', this.handlePointerDown);
    this.listeners = [];
  }
}

/**
 * ARIA live region announcer
 */
export class LiveRegionAnnouncer {
  private politeRegion: HTMLElement;
  private assertiveRegion: HTMLElement;

  constructor() {
    this.politeRegion = this.createLiveRegion('polite');
    this.assertiveRegion = this.createLiveRegion('assertive');
  }

  private createLiveRegion(level: 'polite' | 'assertive'): HTMLElement {
    const region = document.createElement('div');
    region.className = 'live-region';
    region.setAttribute('aria-live', level);
    region.setAttribute('aria-atomic', 'true');
    document.body.appendChild(region);
    return region;
  }

  announce(message: string, priority: 'polite' | 'assertive' = 'polite'): void {
    const region = priority === 'assertive' ? this.assertiveRegion : this.politeRegion;
    
    // Clear and set message
    region.textContent = '';
    setTimeout(() => {
      region.textContent = message;
    }, 100);
  }

  destroy(): void {
    if (this.politeRegion.parentNode) {
      this.politeRegion.parentNode.removeChild(this.politeRegion);
    }
    if (this.assertiveRegion.parentNode) {
      this.assertiveRegion.parentNode.removeChild(this.assertiveRegion);
    }
  }
}

/**
 * Skip link functionality
 */
export function createSkipLink(targetId: string, text: string = 'Skip to main content'): HTMLElement {
  const skipLink = document.createElement('a');
  skipLink.href = `#${targetId}`;
  skipLink.className = 'skip-link';
  skipLink.textContent = text;
  
  skipLink.addEventListener('click', (event) => {
    event.preventDefault();
    const target = document.getElementById(targetId);
    if (target) {
      target.focus();
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });

  return skipLink;
}

/**
 * Initialize accessibility features
 */
export function initializeAccessibility(): {
  keyboardDetector: KeyboardNavigationDetector;
  announcer: LiveRegionAnnouncer;
  cleanup: () => void;
} {
  const keyboardDetector = new KeyboardNavigationDetector();
  const announcer = new LiveRegionAnnouncer();

  // Add skip link
  const skipLink = createSkipLink('main-content', 'Skip to main content');
  document.body.insertBefore(skipLink, document.body.firstChild);

  // Set initial keyboard user state
  document.body.classList.add('mouse-user');

  const cleanup = () => {
    keyboardDetector.destroy();
    announcer.destroy();
    if (skipLink.parentNode) {
      skipLink.parentNode.removeChild(skipLink);
    }
  };

  return {
    keyboardDetector,
    announcer,
    cleanup
  };
}