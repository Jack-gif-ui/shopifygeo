"use client";
import { useEffect, useRef } from "react";
import {
  init,
  use,
  type EChartsCoreOption,
  type EChartsType,
} from "echarts/core";
import { LineChart } from "echarts/charts";
import { GridComponent, TooltipComponent } from "echarts/components";
import { SVGRenderer } from "echarts/renderers";
import { fmt } from "@/lib/metrics";

use([LineChart, GridComponent, TooltipComponent, SVGRenderer]);

function chartTheme(element: HTMLElement) {
  const style = getComputedStyle(element);
  const token = (name: string) => style.getPropertyValue("--" + name).trim();
  const axis = {
    axisLabel: {
      color: token("muted-foreground"),
      fontSize: 11,
      hideOverlap: true,
    },
    axisLine: { show: false },
    axisTick: { show: false },
  };
  return {
    color: [token("chart-1"), token("chart-2"), token("chart-3")],
    textStyle: { fontFamily: style.fontFamily },
    categoryAxis: axis,
    valueAxis: {
      ...axis,
      splitLine: { lineStyle: { type: "dashed", color: token("border") } },
    },
    tooltip: {
      backgroundColor: token("popover"),
      borderColor: token("border"),
      textStyle: { color: token("popover-foreground"), fontSize: 12 },
    },
  };
}

type Line = {
  name: string;
  values: (number | null)[];
  dates?: string[];
  dashed?: boolean;
};
type PlotProps = {
  className: string;
  label?: string;
  categories: string[];
  lines: Line[];
  variant: "overview" | "impact";
  active?: number | null;
};

export function Plot({
  className,
  label,
  categories,
  lines,
  variant,
  active,
}: PlotProps) {
  const div = useRef<HTMLDivElement>(null);
  const instance = useRef<EChartsType | null>(null);
  useEffect(() => {
    const element = div.current!;
    const chart = init(element, chartTheme(element), { renderer: "svg" });
    instance.current = chart;
    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(element);
    return () => {
      observer.disconnect();
      chart.dispose();
      instance.current = null;
    };
  }, []);
  useEffect(() => {
    const overview = variant === "overview";
    const option: EChartsCoreOption = {
      animation: false,
      grid: overview
        ? { left: 0, right: 0, top: 5, bottom: 5 }
        : { top: 12, right: 18, left: 8, bottom: 8, containLabel: true },
      tooltip: {
        show: !overview,
        trigger: "axis",
        confine: true,
        renderMode: "richText",
        axisPointer: { lineStyle: { type: "dashed" } },
      },
      xAxis: {
        type: "category",
        data: categories,
        show: !overview,
        boundaryGap: overview,
        axisLabel: {
          interval: Math.max(0, Math.ceil(categories.length / 7) - 1),
          showMaxLabel: true,
        },
      },
      yAxis: {
        type: "value",
        splitNumber: 4,
        axisLabel: { show: !overview, formatter: (n: number) => fmt(n) },
      },
      series: lines.map(({ name, values, dates, dashed }) => ({
        name,
        type: "line",
        connectNulls: false,
        silent: overview,
        showSymbol: true,
        showAllSymbol: true,
        symbol: "circle",
        symbolSize: 5,
        lineStyle: { type: dashed ? "dashed" : "solid", width: 2 },
        tooltip: dates
          ? {
              valueFormatter: (v: number | null, index: number) =>
                dates[index] + " · " + (v ?? "—"),
            }
          : undefined,
        data: values.map((v, index) =>
          overview && v !== null
            ? {
                value: v,
                symbolSize:
                  active === index ||
                  (values[index - 1] == null && values[index + 1] == null)
                    ? 6
                    : 0,
              }
            : v,
        ),
      })),
    };
    instance.current?.setOption(option, { notMerge: true });
  }, [active, lines, categories, variant]);
  return (
    <div
      ref={div}
      className={className}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={!label}
    />
  );
}
