export async function register() {
  if (
    process.env.NEXT_RUNTIME !== "nodejs" ||
    process.env.NEXT_PHASE === "phase-production-build"
  )
    return;
  const worker = globalThis as typeof globalThis & {
    monitorTimer?: NodeJS.Timeout;
    trafficTimer?: NodeJS.Timeout;
    operationsTimer?: NodeJS.Timeout;
  };
  if (!worker.operationsTimer) {
    const { tickOperations } = await import("./lib/server/operations");
    let running = false;
    worker.operationsTimer = setInterval(async () => {
      if (running) return;
      running = true;
      try {
        await tickOperations();
      } catch {
        console.warn("[operations] unable to poll local queue");
      } finally {
        running = false;
      }
    }, 60000);
    worker.operationsTimer.unref();
  }
  if (
    !worker.trafficTimer &&
    process.env.GOOGLE_CLIENT_ID &&
    process.env.GOOGLE_CLIENT_SECRET
  ) {
    const { tickTraffic } = await import("./lib/server/traffic");
    let running = false;
    worker.trafficTimer = setInterval(async () => {
      if (running) return;
      running = true;
      try {
        await tickTraffic();
      } catch {
        console.warn("[traffic] unable to poll local queue");
      } finally {
        running = false;
      }
    }, 60000);
    worker.trafficTimer.unref();
  }
  if (!process.env.AI_MONITOR_SHOPS || !Number(process.env.AI_DAILY_LIMIT))
    return;
  const { tick } = await import("./lib/server/monitor");
  if (worker.monitorTimer) return;
  let busy = false;
  worker.monitorTimer = setInterval(async () => {
    if (busy) return;
    busy = true;
    try {
      await tick();
    } catch {
      console.warn("[monitor] unable to poll local queue");
    } finally {
      busy = false;
    }
  }, 60000);
  worker.monitorTimer.unref();
}
