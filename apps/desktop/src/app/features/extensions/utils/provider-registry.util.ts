import type {
  ProviderRegistryEntry,
  ProviderRegistrySnapshot,
} from '../models/provider-registry.model';

export function buildProviderRegistry(snapshot: ProviderRegistrySnapshot): ProviderRegistryEntry[] {
  const ollamaHealth =
    snapshot.ollamaModels === null
      ? 'not-checked'
      : snapshot.ollamaModels.length > 0
        ? 'ready'
        : 'unavailable';
  const ttsHealth =
    snapshot.localJapaneseVoices === null
      ? 'not-checked'
      : snapshot.localJapaneseVoices > 0
        ? 'ready'
        : 'unavailable';
  return [
    {
      id: 'manga-ocr-local',
      name: 'Manga OCR local',
      domain: 'ocr',
      health: snapshot.ocrConfigured ? 'ready' : 'unavailable',
      execution: 'in-process',
      version: null,
      capabilities: ['OCR de recortes locais', 'cancelamento do worker'],
      permissions: ['texto e imagem do recorte local selecionado'],
      note: 'O modelo e o worker são provisionados localmente; não há download nesta tela.',
    },
    {
      id: 'translation-disabled',
      name: 'Tradução desativada',
      domain: 'translation',
      health: 'ready',
      execution: 'in-process',
      version: 'disabled-provider-v1',
      capabilities: ['fallback offline explícito'],
      permissions: [],
      note: 'Não envia texto e não produz tradução.',
    },
    {
      id: 'ollama-local',
      name: 'Ollama em loopback',
      domain: 'translation',
      health: ollamaHealth,
      execution: 'loopback-only',
      version: 'ollama-api-generate/prompt-v3-glossary',
      capabilities: ['geração local opcional', 'timeout e cancelamento'],
      permissions: ['texto/contexto apenas após ação explícita de tradução'],
      note:
        snapshot.ollamaModels === null
          ? 'Não consultado; verificar é uma ação explícita e acessa somente o Ollama local.'
          : snapshot.ollamaModels.length
            ? `${snapshot.ollamaModels.length} modelos locais reportados.`
            : 'Sem modelos locais disponíveis.',
    },
    {
      id: 'lindera-ipadic',
      name: 'Lindera / IPADIC',
      domain: 'dictionary',
      health: snapshot.dictionaryRelease ? 'ready' : 'unavailable',
      execution: 'in-process',
      version: snapshot.dictionaryRelease,
      capabilities: ['segmentação morfológica', 'leitura e lema'],
      permissions: [],
      note: 'Execução local. O dicionário não fornece classificação JLPT confiável.',
    },
    {
      id: 'grammar-catalog',
      name: 'Catálogo gramatical',
      domain: 'grammar',
      health: 'ready',
      execution: 'in-process',
      version: snapshot.grammarRulesetVersion,
      capabilities: ['padrões conservadores', 'spans UTF-8/UTF-16'],
      permissions: [],
      note: 'Regras candidatas não equivalem a análise gramatical completa.',
    },
    {
      id: 'web-speech-local',
      name: 'Web Speech local',
      domain: 'tts',
      health: ttsHealth,
      execution: 'system-webview',
      version: null,
      capabilities: ['fala japonesa marcada como local'],
      permissions: ['texto selecionado para fala'],
      note: 'Usa vozes do sistema/WebView; o app não instala pacotes de voz.',
    },
    {
      id: 'declarative-profiles',
      name: 'Perfis e glossários declarativos',
      domain: 'game',
      health: 'ready',
      execution: 'declarative',
      version: 'profile-json-v1',
      capabilities: ['perfis OCR JSON', 'glossário JSON'],
      permissions: ['importação após prévia'],
      note: 'Dados declarativos validados; não são código executável.',
    },
    {
      id: 'third-party-extensions',
      name: 'Código de extensões de terceiros',
      domain: 'export',
      health: 'blocked',
      execution: 'declarative',
      version: null,
      capabilities: [],
      permissions: [],
      note: 'Bloqueado: o app não tem sandbox/isolamento de processo comprovado para plugins.',
    },
  ];
}
