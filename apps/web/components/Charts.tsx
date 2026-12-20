"use client";
import { useEffect, useRef } from "react";
import { init, use, graphic, type EChartsCoreOption } from "echarts/core";
import { LineChart } from "echarts/charts";
import { GridComponent, TooltipComponent } from "echarts/components";
import { SVGRenderer } from "echarts/renderers";
import { fmt, type Stats, type Report } from "@/lib/metrics";
use([LineChart, GridComponent, TooltipComponent, SVGRenderer]);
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
  const div = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const chart = init(div.current!, null, { renderer: "svg" });
    const keys: (keyof Stats)[] =
      mode === "clicks"
        ? ["clicks", "aiClicks"]
        : ["impressions", "aiImpressions"];
    const name = mode === "clicks" ? "点击" : "曝光";
    const option: EChartsCoreOption = {
      animation: false,
      grid: { top: 15, right: 16, left: 48, bottom: 32 },
      tooltip: {
        trigger: "axis",
        confine: true,
        renderMode: "richText",
        backgroundColor: "#152548",
        borderWidth: 0,
        padding: 12,
        textStyle: { color: "#fff", fontSize: 12 },
        axisPointer: { lineStyle: { color: "#9ba9c6", type: "dashed" } },
      },
      xAxis: {
        type: "category",
        data: days.map((d) => d.date.slice(5).replace("-", "/")),
        boundaryGap: false,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          interval: Math.ceil(days.length / 7) - 1,
          showMaxLabel: true,
          hideOverlap: true,
          color: "#79869b",
          margin: 13,
          fontFamily: "Inter Variable",
        },
      },
      yAxis: {
        type: "value",
        min: 0,
        splitNumber: 4,
        splitLine: { lineStyle: { type: "dashed", color: "#e5eaf1" } },
        axisLabel: {
          color: "#79869b",
          fontFamily: "Inter Variable",
          formatter: (v: number) => fmt(v),
        },
      },
      series: keys.map((key, i) => {
        const color = i ? "#14afa0" : "#4166ed";
        return {
          name: (i ? "AI 搜索" : "搜索总") + name,
          type: "line",
          smooth: 0.32,
          symbol: "circle",
          showSymbol: false,
          symbolSize: 7,
          itemStyle: { color, borderColor: "#fff", borderWidth: 1.6 },
          lineStyle: { color, width: 2.7 },
          areaStyle: {
            color: new graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: color + "42" },
              { offset: 1, color: color + "02" },
            ]),
          },
          data: hidden === i ? [] : days.map((d) => d[key]),
        };
      }),
    };
    chart.setOption(option);
    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(div.current!);
    return () => {
      observer.disconnect();
      chart.dispose();
    };
  }, [days, mode, hidden]);
  return (
    <div
      className="chart"
      ref={div}
      aria-label={
        "Google 搜索与 AI 搜索每日" +
        (mode === "clicks" ? "点击" : "曝光") +
        "趋势"
      }
      role="img"
    />
  );
}
export function Spark({ values, color }: { values: number[]; color: string }) {
  const low = Math.min(...values),
    range = Math.max(...values) - low || 1;
  const points = values.map((v, i) => [
    (i * 108) / (values.length - 1),
    32 - ((v - low) * 26) / range,
  ]);
  const id = "spark" + color.slice(1);
  const line = points.reduce((s, [x, y], i) => {
    if (!i) return "M0 " + y;
    const [a, b] = points[i - 1];
    return (
      s +
      " C" +
      (x + a) / 2 +
      " " +
      b +
      " " +
      (x + a) / 2 +
      " " +
      y +
      " " +
      x +
      " " +
      y
    );
  }, "");
  return (
    <svg className="spark" viewBox="0 0 108 40" aria-hidden="true">
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop stopColor={color} stopOpacity=".23" />
          <stop offset="1" stopColor={color} stopOpacity=".01" />
        </linearGradient>
      </defs>
      <path d={line + "V40 H0 Z"} fill={"url(#" + id + ")"} />
      <path
        d={line}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}
