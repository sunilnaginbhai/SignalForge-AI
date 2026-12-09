import fs from 'node:fs';
import path from 'node:path';
import { loadMarketDataset } from '../dataset/loader.js';
import { buildDashboardSnapshot } from '../shock/shock.js';

async function main() {
  const dataset = loadMarketDataset();
  const snapshot = await buildDashboardSnapshot(dataset);

  const outDir = path.resolve(process.cwd(), 'outputs');
  fs.mkdirSync(outDir, { recursive: true });

  const forecastsPayload = {
    generatedForCutoff: snapshot.datasetInfo.cutoffDate,
    datasetOrigin: snapshot.datasetInfo.origin,
    datasetName: snapshot.datasetInfo.datasetName,
    engineMode: snapshot.engineMode,
    brierEvaluation: snapshot.brierEvaluation,
    forecasts: snapshot.analyses.map((a) => ({
      ...a.forecast,
      judgeVerdict: a.debate.judgeVerdict,
      verifiedCitationCount: a.debate.verifiedClaims.length,
      rejectedClaimCount: a.debate.rejectedClaims.length
    }))
  };

  fs.writeFileSync(path.join(outDir, 'forecasts.json'), JSON.stringify(forecastsPayload, null, 2));
  fs.writeFileSync(path.join(outDir, 'portfolio.json'), JSON.stringify(snapshot.portfolio, null, 2));

  console.log(`Exported outputs/forecasts.json and outputs/portfolio.json (${snapshot.datasetInfo.origin}).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
