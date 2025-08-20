/**
 * Accessibility Tests
 * Tests for keyboard navigation and accessibility utilities
 */

import {
  getFocusableElements,
  focusNext,
  focusPrevious,
  focusFirst,
  focusLast,
  FocusTrap,
  KeyboardNavigationDetector,
  LiveRegionAnnouncer,
  handleKeyboardNavigation
} from '../keyboard-navigation';

// Mock DOM environment
const mockElement = (tag: string, attributes: Record<string, string> = {}) => {
  const element = document.createElement(tag);
  Object.entries(attributes).forEach(([key, value]) => {
    element.setAttribute(key, value);
  });
  
  // Mock offsetWidth and offsetHeight for visibility detection
  Object.defineProperty(element, 'offsetWidth', {
    get: () => attributes.style?.includes('display: none') ? 0 : 100
  });
  Object.defineProperty(element, 'offsetHeight', {
    get: () => attributes.style?.includes('display: none') ? 0 : 100
  });
  
  // Mock focus method
  element.focus = jest.fn();
  
  return element;
};

describe('Accessibility Utilities', () => {
  let container: HTMLElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    document.body.removeChild(container);
  });

  describe('getFocusableElements', () => {
    it('should find focusable elements', () => {
      const button = mockElement('button');
      const input = mockElement('input');
      const disabledButton = mockElement('button', { disabled: 'true' });
      const hiddenInput = mockElement('input', { style: 'display: none' });

      container.appendChild(button);
      container.appendChild(input);
      container.appendChild(disabledButton);
      container.appendChild(hiddenInput);

      const focusable = getFocusableElements(container);
      expect(focusable).toHaveLength(2);
      expect(focusable).toContain(button);
      expect(focusable).toContain(input);
    });

    it('should include disabled elements when skipDisabled is false', () => {
      const button = mockElement('button');
      const disabledButton = mockElement('button', { disabled: 'true' });

      container.appendChild(button);
      container.appendChild(disabledButton);

      const focusable = getFocusableElements(container, { skipDisabled: false });
      expect(focusable).toHaveLength(2);
    });

    it('should find elements with custom selector', () => {
      const customElement = mockElement('div', { 'data-focusable': 'true' });
      container.appendChild(customElement);

      const focusable = getFocusableElements(container, {
        customSelector: '[data-focusable="true"]'
      });
      expect(focusable).toHaveLength(1);
      expect(focusable).toContain(customElement);
    });
  });

  describe('Focus Navigation', () => {
    let button1: HTMLElement;
    let button2: HTMLElement;
    let button3: HTMLElement;

    beforeEach(() => {
      button1 = mockElement('button');
      button2 = mockElement('button');
      button3 = mockElement('button');

      container.appendChild(button1);
      container.appendChild(button2);
      container.appendChild(button3);
    });

    it('should focus first element', () => {
      const spy = jest.spyOn(button1, 'focus');
      focusFirst(container);
      expect(spy).toHaveBeenCalled();
    });

    it('should focus last element', () => {
      const spy = jest.spyOn(button3, 'focus');
      focusLast(container);
      expect(spy).toHaveBeenCalled();
    });

    it('should focus next element', () => {
      const spy = jest.spyOn(button2, 'focus');
      focusNext(container, button1);
      expect(spy).toHaveBeenCalled();
    });

    it('should focus previous element', () => {
      const spy = jest.spyOn(button1, 'focus');
      focusPrevious(container, button2);
      expect(spy).toHaveBeenCalled();
    });

    it('should wrap to first element when at end', () => {
      const spy = jest.spyOn(button1, 'focus');
      focusNext(container, button3, { wrap: true });
      expect(spy).toHaveBeenCalled();
    });

    it('should wrap to last element when at beginning', () => {
      const spy = jest.spyOn(button3, 'focus');
      focusPrevious(container, button1, { wrap: true });
      expect(spy).toHaveBeenCalled();
    });
  });

  describe('FocusTrap', () => {
    let focusTrap: FocusTrap;
    let button1: HTMLElement;
    let button2: HTMLElement;

    beforeEach(() => {
      button1 = mockElement('button');
      button2 = mockElement('button');
      container.appendChild(button1);
      container.appendChild(button2);

      focusTrap = new FocusTrap(container);
    });

    afterEach(() => {
      focusTrap.destroy();
    });

    it('should activate focus trap', () => {
      const spy = jest.spyOn(button1, 'focus');
      focusTrap.activate();
      expect(container.classList.contains('focus-trap-active')).toBe(true);
      expect(spy).toHaveBeenCalled();
    });

    it('should deactivate focus trap', () => {
      focusTrap.activate();
      focusTrap.deactivate();
      expect(container.classList.contains('focus-trap-active')).toBe(false);
    });

    it('should handle Tab key navigation', () => {
      focusTrap.activate();
      button1.focus();

      const event = new KeyboardEvent('keydown', { key: 'Tab' });
      const spy = jest.spyOn(button2, 'focus');
      
      document.dispatchEvent(event);
      expect(spy).toHaveBeenCalled();
    });
  });

  describe('KeyboardNavigationDetector', () => {
    let detector: KeyboardNavigationDetector;

    beforeEach(() => {
      detector = new KeyboardNavigationDetector();
    });

    afterEach(() => {
      detector.destroy();
    });

    it('should detect keyboard navigation', () => {
      const event = new KeyboardEvent('keydown', { key: 'Tab' });
      document.dispatchEvent(event);
      expect(detector.getIsKeyboardUser()).toBe(true);
      expect(document.body.classList.contains('keyboard-user')).toBe(true);
    });

    it('should detect mouse navigation', () => {
      const event = new MouseEvent('mousedown');
      document.dispatchEvent(event);
      expect(detector.getIsKeyboardUser()).toBe(false);
      expect(document.body.classList.contains('mouse-user')).toBe(true);
    });

    it('should notify listeners of changes', () => {
      const listener = jest.fn();
      detector.addListener(listener);

      const keyEvent = new KeyboardEvent('keydown', { key: 'Tab' });
      document.dispatchEvent(keyEvent);
      expect(listener).toHaveBeenCalledWith(true);

      const mouseEvent = new MouseEvent('mousedown');
      document.dispatchEvent(mouseEvent);
      expect(listener).toHaveBeenCalledWith(false);
    });
  });

  describe('LiveRegionAnnouncer', () => {
    let announcer: LiveRegionAnnouncer;

    beforeEach(() => {
      announcer = new LiveRegionAnnouncer();
    });

    afterEach(() => {
      announcer.destroy();
    });

    it('should create live regions', () => {
      const politeRegion = document.querySelector('[aria-live="polite"]');
      const assertiveRegion = document.querySelector('[aria-live="assertive"]');
      
      expect(politeRegion).toBeTruthy();
      expect(assertiveRegion).toBeTruthy();
    });

    it('should announce messages', (done) => {
      const message = 'Test announcement';
      announcer.announce(message, 'polite');

      setTimeout(() => {
        const politeRegion = document.querySelector('[aria-live="polite"]');
        expect(politeRegion?.textContent).toBe(message);
        done();
      }, 150);
    });
  });

  describe('handleKeyboardNavigation', () => {
    let button1: HTMLElement;
    let button2: HTMLElement;

    beforeEach(() => {
      button1 = mockElement('button');
      button2 = mockElement('button');
      container.appendChild(button1);
      container.appendChild(button2);
      button1.focus();
    });

    it('should handle Tab key', () => {
      const event = new KeyboardEvent('keydown', { key: 'Tab' });
      const spy = jest.spyOn(button2, 'focus');
      
      const handled = handleKeyboardNavigation(event, container);
      expect(handled).toBe(true);
      expect(spy).toHaveBeenCalled();
    });

    it('should handle Arrow keys', () => {
      const event = new KeyboardEvent('keydown', { key: 'ArrowDown' });
      const spy = jest.spyOn(button2, 'focus');
      
      const handled = handleKeyboardNavigation(event, container);
      expect(handled).toBe(true);
      expect(spy).toHaveBeenCalled();
    });

    it('should handle Home key', () => {
      button2.focus();
      const event = new KeyboardEvent('keydown', { key: 'Home' });
      const spy = jest.spyOn(button1, 'focus');
      
      const handled = handleKeyboardNavigation(event, container);
      expect(handled).toBe(true);
      expect(spy).toHaveBeenCalled();
    });

    it('should handle End key', () => {
      const event = new KeyboardEvent('keydown', { key: 'End' });
      const spy = jest.spyOn(button2, 'focus');
      
      const handled = handleKeyboardNavigation(event, container);
      expect(handled).toBe(true);
      expect(spy).toHaveBeenCalled();
    });

    it('should not handle other keys', () => {
      const event = new KeyboardEvent('keydown', { key: 'Enter' });
      const handled = handleKeyboardNavigation(event, container);
      expect(handled).toBe(false);
    });
  });
});