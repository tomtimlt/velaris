import { createRouter, publicQuery } from "./middleware";
import { authRouter } from "./routers/auth";
import { adminRouter } from "./routers/admin";
import { presetsRouter } from "./routers/presets";
import { marketRouter } from "./routers/market";
import { alertsRouter } from "./routers/alerts";
import { assetsRouter } from "./routers/assets";
import { calendarRouter } from "./routers/calendar";
import { correlationRouter } from "./routers/correlation";
import { liveRouter } from "./routers/live";
import { macroDataRouter } from "./routers/macroData";
import { microstructureRouter } from "./routers/microstructure";
import { positioningRouter } from "./routers/positioning";
import { predictionsRouter } from "./routers/predictions";
import { ratesRouter } from "./routers/rates";
import { researchRouter } from "./routers/research";
import { seasonalityRouter } from "./routers/seasonality";
import { worldRouter } from "./routers/world";
import { monitorRouter } from "./routers/monitor";
import { trendRouter } from "./routers/trend";
import { chartRouter } from "./routers/chart";
import { biasRouter } from "./routers/bias";
import { backtestRouter } from "./routers/backtest";
import { statLabRouter } from "./routers/statLab";
import { pairsRouter } from "./routers/pairs";
import { riskRouter } from "./routers/risk";

export const appRouter = createRouter({
  ping: publicQuery.query(() => ({ ok: true, ts: Date.now() })),
  auth: authRouter,
  admin: adminRouter,
  presets: presetsRouter,
  market: marketRouter,
  alerts: alertsRouter,
  assets: assetsRouter,
  calendar: calendarRouter,
  correlation: correlationRouter,
  live: liveRouter,
  macroData: macroDataRouter,
  microstructure: microstructureRouter,
  positioning: positioningRouter,
  predictions: predictionsRouter,
  rates: ratesRouter,
  research: researchRouter,
  seasonality: seasonalityRouter,
  world: worldRouter,
  monitor: monitorRouter,
  trend: trendRouter,
  chart: chartRouter,
  bias: biasRouter,
  backtest: backtestRouter,
  statLab: statLabRouter,
  pairs: pairsRouter,
  risk: riskRouter,
});

export type AppRouter = typeof appRouter;
