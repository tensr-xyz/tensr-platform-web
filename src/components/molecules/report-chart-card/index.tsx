'use client';

import React, { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Download, Maximize2 } from 'lucide-react';
import type { AnalysisReportChart } from '@/lib/analysis-report-types';
import { ReportChart } from '@/components/molecules/report-chart';
import { Button } from '@/components/atoms/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/molecules/dropdown';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/molecules/dialog';
import { exportSvgElementAsPng, exportSvgElementAsSvg } from '@/utils/chart-export';
import type { ChartStylePreset } from '@/lib/chart-theme';
type Props = {
  chart: AnalysisReportChart;
  onAnnotate?: () => void;
  onExportError?: (message: string) => void;
};

export function ReportChartCard({ chart, onAnnotate, onExportError }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const fullscreenRef = useRef<HTMLDivElement>(null);
  const exportRef = useRef<HTMLDivElement>(null);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);
  const [exportMounted, setExportMounted] = useState(false);
  const [preset, setPreset] = useState<ChartStylePreset>('default');
  const title = chart.title || 'chart';
  const getSvg = (scope: 'inline' | 'fullscreen' | 'export') => {
    const root =
      scope === 'fullscreen'
        ? fullscreenRef.current
        : scope === 'export'
          ? exportRef.current
          : containerRef.current;
    return root?.querySelector('svg') ?? null;
  };

  const handleExport = async (format: 'svg' | 'png', scope: 'inline' | 'fullscreen' = 'inline') => {
    if (scope !== 'fullscreen') {
      flushSync(() => setExportMounted(true));
    }
    const svg = getSvg(scope === 'fullscreen' ? 'fullscreen' : 'export') ?? getSvg(scope);
    if (!svg) {
      onExportError?.('Chart not ready to export');
      return;
    }
    try {
      if (format === 'svg') {
        exportSvgElementAsSvg(svg, title);
      } else {
        await exportSvgElementAsPng(svg, title);
      }
    } catch {
      onExportError?.('Failed to export chart');
    } finally {
      if (scope !== 'fullscreen') setExportMounted(false);
    }
  };

  return (
    <>
      <div className="overflow-hidden rounded-md border border-border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/30 px-3 py-2 print:hidden">
          <h4 className="text-[12.5px] font-medium text-foreground">{title}</h4>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-[11px]"
              onClick={() => setPreset(preset === 'apa' ? 'default' : 'apa')}
            >
              {preset === 'apa' ? 'Default style' : 'APA style'}
            </Button>
            {onAnnotate ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-[11px]"
                onClick={onAnnotate}
              >
                Annotate
              </Button>
            ) : null}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-[11px]"
              onClick={() => setFullscreenOpen(true)}
              aria-label="View chart fullscreen"
            >
              <Maximize2 className="mr-1 size-3" aria-hidden />
              Expand
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-[11px]">
                  <Download className="mr-1 size-3" aria-hidden />
                  Download
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => void handleExport('png')}>
                  PNG image
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => void handleExport('svg')}>SVG</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
        <div ref={containerRef} className="p-4 pb-2">
          <ReportChart chart={chart} density="inline" preset={preset} />
        </div>
      </div>

      <Dialog open={fullscreenOpen} onOpenChange={setFullscreenOpen}>
        <DialogContent className="max-h-[90vh] max-w-5xl overflow-auto">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
          </DialogHeader>
          <div ref={fullscreenRef} className="min-h-[420px] p-2">
            <ReportChart chart={chart} density="comfortable" preset={preset} />
          </div>
          <div className="flex justify-end gap-1 pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-[11px]"
              onClick={() => void handleExport('png', 'fullscreen')}
            >
              Download PNG
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-[11px]"
              onClick={() => void handleExport('svg', 'fullscreen')}
            >
              Download SVG
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {exportMounted ? (
        <div
          ref={exportRef}
          className="pointer-events-none fixed -left-[10000px] top-0 w-[880px]"
          aria-hidden
        >
          <ReportChart chart={chart} density="comfortable" preset={preset} />
        </div>
      ) : null}
    </>
  );
}
