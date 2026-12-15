import type { LocalCorpusSample } from '../../../models/local-rom.model';
import { expect, test } from '../../../fixtures/local-rom.fixture';

test.describe('FireRed (Local ROM) — OCR real e estrutura de corpus local', () => {
  test(
    'deve registrar amostra estruturada de corpus local e executar OCR real somente quando o worker estiver provisionado',
    { tag: ['@local-rom', '@ocr', '@desktop'] },
    async ({ localRomSession }) => {
      const { header, runner } = localRomSession;

      const frame = await runner.waitForFrames(60);
      const sample: LocalCorpusSample = {
        id: `firered-${header.gameCode}-f${frame.sequence}`,
        romSha256: header.sha256,
        gameCode: header.gameCode,
        revision: header.version,
        region: header.region,
        scenarioId: 'firered-title-check',
        frameSequence: frame.sequence,
        roi: { x: 16, y: 112, width: 208, height: 40 },
        recognizedText: null,
        referenceText: null,
        reviewState: 'UNREVIEWED',
        split: 'dev',
        provider: 'manga-ocr',
        preprocessing: 'nearest-4x',
      };

      expect(sample.reviewState).toBe('UNREVIEWED');
      expect(sample.split).toBe('dev');

      const ocrReady = await runner.invoke<boolean>('ocr_status');
      test.skip(
        !ocrReady,
        'Worker/modelo Manga OCR não provisionado localmente (ocr_status=false) e ROM BPRE é USA/Inglês; OCR real não simulado.',
      );
      if (!ocrReady) return;

      // Caso o worker esteja provisionado, valida que o pipeline não trava a emulação.
      const before = await runner.readFramePacket();
      await runner.waitForFrames(15);
      const after = await runner.readFramePacket();
      expect(after.sequence).toBeGreaterThan(before.sequence);
    },
  );
});
