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
import { fmt, type Stats, type Report } from "@/lib/metrics";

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
  variant: "overview" | "impact" | "demo" | "spark";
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
    const spark = variant === "spark",
      overview = variant === "overview";
    const compact = spark || overview;
    const option: EChartsCoreOption = {
      animation: false,
      grid: compact
        ? { left: 0, right: 0, top: 5, bottom: 5 }
        : { top: 12, right: 18, left: 8, bottom: 8, containLabel: true },
      tooltip: {
        show: !compact,
        trigger: "axis",
        confine: true,
        renderMode: "richText",
        axisPointer: { lineStyle: { type: "dashed" } },
      },
      xAxis: {
        type: "category",
        data: categories,
        show: !compact,
        boundaryGap: overview,
        axisLabel: {
          interval: Math.max(0, Math.ceil(categories.length / 7) - 1),
          showMaxLabel: true,
        },
      },
      yAxis: {
        type: "value",
        scale: spark,
        show: !spark,
        splitNumber: 4,
        axisLabel: { show: !compact, formatter: (n: number) => fmt(n) },
      },
      series: lines.map(({ name, values, dates, dashed }) => ({
        name,
        type: "line",
        connectNulls: false,
        silent: compact,
        smooth: spark || variant === "demo" ? 0.32 : false,
        showSymbol: overview || variant === "impact",
        showAllSymbol: true,
        symbol: "circle",
        symbolSize: 5,
        lineStyle: { type: dashed ? "dashed" : "solid", width: 2 },
        areaStyle: spark || variant === "demo" ? { opacity: 0.06 } : undefined,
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

export type Mode = "clicks" | "impressions";
export function Trend({
  days,
  mode,
  hidden,
}: {
  days: Report["period"];
  mode: Mode;
  hidden: number;
}) {
  const keys: (keyof Stats)[] =
    mode === "clicks"
      ? ["clicks", "aiClicks"]
      : ["impressions", "aiImpressions"];
  const name = mode === "clicks" ? "点击" : "曝光";
  return (
    <Plot
      variant="demo"
      className="chart"
      label={"Google 搜索与 AI 搜索每日" + name + "趋势"}
      categories={days.map((d) => d.date.slice(5).replace("-", "/"))}
      lines={keys.map((key, i) => ({
        name: (i ? "AI 搜索" : "搜索总") + name,
        values: hidden === i ? [] : days.map((d) => d[key]),
      }))}
    />
  );
}
export function Spark({ values }: { values: number[] }) {
  return (
    <Plot
      variant="spark"
      className="spark"
      categories={values.map((_, i) => String(i))}
      lines={[{ name: "", values }]}
    />
  );
}
