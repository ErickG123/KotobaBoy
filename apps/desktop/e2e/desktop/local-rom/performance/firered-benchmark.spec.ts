import { expect, test } from '../../../fixtures/local-rom.fixture';

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.ceil((sorted.length - 1) * (p / 100)));
  return sorted[index] ?? 0;
}

test.describe('FireRed (Local ROM) — Benchmark Reproduzível com Gameplay Real', () => {
  test(
    'deve medir FPS, frame time, PCM e latência em execução normal e sob carga de diagnóstico/NLP',
    { tag: ['@local-rom', '@performance', '@desktop'] },
    async ({ localRomSession }, testInfo) => {
      const { header, runner } = localRomSession;

      const measurePhase = async (withDiagnosticsAndNlp: boolean) => {
        const intervalsMs: number[] = [];
        const startAudio = await runner.readAudioMetrics();
        const startFrame = await runner.readFramePacket();
        const t0 = performance.now();
        let lastSeq = startFrame.sequence;
        let lastTime = t0;

        while (lastSeq - startFrame.sequence < 120) {
          const current = await runner.readFramePacket();
          if (current.sequence > lastSeq) {
            const now = performance.now();
            intervalsMs.push(now - lastTime);
            lastTime = now;
            lastSeq = current.sequence;

            if (withDiagnosticsAndNlp && lastSeq % 30 === 0) {
              await runner.readMemory('wram', 0, 64);
              await runner.invoke('analyze_japanese', { text: '冒険に出かけよう！' });
            }
          }
        }

        const elapsedSec = (performance.now() - t0) / 1000;
        const endAudio = await runner.readAudioMetrics();
        const framesRendered = lastSeq - startFrame.sequence;

        return {
          framesRendered,
          elapsedSec: Number(elapsedSec.toFixed(3)),
          fps: Number((framesRendered / elapsedSec).toFixed(2)),
          frameIntervalP50Ms: Number(percentile(intervalsMs, 50).toFixed(2)),
          frameIntervalP95Ms: Number(percentile(intervalsMs, 95).toFixed(2)),
          pcmProducedDelta: endAudio.producedFrames - startAudio.producedFrames,
          underrunsDelta: endAudio.underrunFrames - startAudio.underrunFrames,
        };
      };

      const scenarioA = await measurePhase(false);
      const scenarioB = await measurePhase(true);

      await testInfo.attach('firered-benchmark-metrics.json', {
        body: JSON.stringify({ rom: header, scenarioA, scenarioB }, null, 2),
        contentType: 'application/json',
      });

      expect(scenarioA.fps).toBeGreaterThan(20);
      expect(scenarioA.pcmProducedDelta).toBeGreaterThan(0);
      expect(scenarioB.fps).toBeGreaterThan(15);
      expect(scenarioB.pcmProducedDelta).toBeGreaterThan(0);

      console.log('FIRERED_BENCHMARK_JSON=' + JSON.stringify({ scenarioA, scenarioB }));
    },
  );
});
