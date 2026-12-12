'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { cn } from '@/utils';
import { Loader } from '@/components/molecules/loading';

// Dynamically import xterm to avoid SSR issues
// @ts-ignore - Dynamic import type resolution issue
const TerminalComponent = dynamic(() => import('./terminal-component'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center bg-background">
      <Loader size="sm" centered message="Loading terminal" />
    </div>
  ),
}) as React.ComponentType<{ onCommand?: (command: string) => string | null }>;

interface TerminalProps {
  className?: string;
  onCommand?: (command: string) => string | null;
}

const Terminal: React.FC<TerminalProps> = ({ className, onCommand }) => {
  return (
    <div className={cn('h-full bg-background', className)}>
      <TerminalComponent onCommand={onCommand} />
    </div>
  );
};

export default Terminal;
