'use client';

import { useEffect } from 'react';

export function KeyboardViewport() {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;

    let frame = 0;

    const pin = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const height = Math.max(1, Math.round(viewport.height));
        const body = document.body;
        document.documentElement.style.setProperty('--vvh', `${height}px`);
        body.style.height = `${height}px`;
        body.style.maxHeight = `${height}px`;
        body.style.top = '0px';
        body.style.transform = '';
        const shift = Math.round(-body.getBoundingClientRect().top);
        if (Math.abs(shift) > 1) body.style.transform = `translate3d(0, ${shift}px, 0)`;

        document.querySelectorAll('[data-chat-desk]').forEach((node) => {
          if (!(node instanceof HTMLElement)) return;
          node.style.maxHeight = '';
          node.style.transform = '';
        });
        const active = document.activeElement;
        const desk = active instanceof HTMLElement ? active.closest('[data-chat-desk]') : null;
        if (!(desk instanceof HTMLElement) || height > window.innerHeight - 80) return;
        const box = desk.getBoundingClientRect();
        const lift = box.top < 0 ? Math.round(-box.top) : 0;
        if (lift) desk.style.transform = `translate3d(0, ${lift}px, 0)`;
        const nextTop = Math.max(0, box.top);
        if (box.bottom > viewport.height + 1 || lift) {
          desk.style.maxHeight = `${Math.max(160, Math.round(viewport.height - nextTop))}px`;
        }
        const scroller = desk.querySelector('[data-chat-scroll]');
        if (scroller instanceof HTMLElement) scroller.scrollTop = scroller.scrollHeight;
      });
    };

    const onFocus = (event: FocusEvent) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      if (target.tagName !== 'INPUT' && target.tagName !== 'TEXTAREA' && !target.isContentEditable) {
        return;
      }
      pin();
      window.setTimeout(pin, 60);
      window.setTimeout(pin, 320);
    };

    pin();
    viewport.addEventListener('resize', pin);
    viewport.addEventListener('scroll', pin);
    window.addEventListener('orientationchange', pin);
    document.addEventListener('focusin', onFocus);
    return () => {
      cancelAnimationFrame(frame);
      viewport.removeEventListener('resize', pin);
      viewport.removeEventListener('scroll', pin);
      window.removeEventListener('orientationchange', pin);
      document.removeEventListener('focusin', onFocus);
      document.documentElement.style.removeProperty('--vvh');
      document.body.style.height = '';
      document.body.style.maxHeight = '';
      document.body.style.top = '';
      document.body.style.transform = '';
    };
  }, []);

  return null;
}
