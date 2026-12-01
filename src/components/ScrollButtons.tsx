
'use client';

import { Button } from '@/components/ui/button';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { useState, useEffect } from 'react';
import { cn } from '@/lib/utils';

export default function ScrollButtons() {
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [showScrollDown, setShowScrollDown] = useState(true);

  useEffect(() => {
    const checkScrollPosition = () => {
      const isScrolled = window.scrollY > 300;
      setShowScrollTop(isScrolled);
      const nearTop = window.scrollY < 120;
      const nearBottom =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 200;
      setShowScrollDown(nearTop && !nearBottom);
    };

    window.addEventListener('scroll', checkScrollPosition);
    checkScrollPosition(); // Check on mount

    return () => window.removeEventListener('scroll', checkScrollPosition);
  }, []);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const scrollToBottom = () => {
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' });
  };

  return (
    <div className="fixed bottom-40 md:bottom-24 right-5 z-40 flex flex-col gap-2 print-hidden">
        <Button
            onClick={scrollToBottom}
            className={cn(
                'h-12 w-12 rounded-full bg-primary/80 backdrop-blur-sm text-primary-foreground shadow-lg transition-all hover:bg-primary',
                showScrollDown ? 'opacity-100 scale-100' : 'opacity-0 scale-0 pointer-events-none'
            )}
            aria-label="Descer para o final da página"
            tabIndex={showScrollDown ? 0 : -1}
            aria-hidden={!showScrollDown}
        >
            <ArrowDown className="h-6 w-6" />
        </Button>
        <Button
            onClick={scrollToTop}
            className={cn(
                'h-12 w-12 rounded-full bg-primary/80 backdrop-blur-sm text-primary-foreground shadow-lg transition-all hover:bg-primary',
                showScrollTop ? 'opacity-100 scale-100' : 'opacity-0 scale-0 pointer-events-none'
            )}
            aria-label="Ir para o topo da página"
            tabIndex={showScrollTop ? 0 : -1}
            aria-hidden={!showScrollTop}
        >
            <ArrowUp className="h-6 w-6" />
        </Button>
    </div>
  );
}
