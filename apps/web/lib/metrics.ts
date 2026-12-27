export const fmt = (x: number) =>
  x.toLocaleString("en-US", { maximumFractionDigits: 0 });
export const ratio = (a: number, b: number) =>
  b ? ((a * 100) / b).toFixed(2) + "%" : "—";
