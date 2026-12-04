import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnDestroy,
  OnInit,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { AppStateService } from '../../core/services/app-state.service';
import { KbSectionHeaderComponent } from '../../shared/ui/section-header/kb-section-header.component';
import type {
  CompanionCitation,
  CompanionDialog,
  PendingCompanionLocalRequest,
  CompanionMessage,
  CompanionProfile,
  CompanionToken,
} from './models/companion.model';
import { CompanionService } from './services/companion.service';
import { buildCompanionLocalPrompt, buildCompanionLocalTurns } from './utils/companion-chat.util';
import {
  companionHistoryKey,
  readCompanionHistory,
  writeCompanionHistory,
} from './utils/companion-history.util';

@Component({
  selector: 'app-companion-page',
  imports: [KbSectionHeaderComponent, RouterLink],
  templateUrl: './companion.page.html',
  styleUrl: './companion.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CompanionPage implements OnInit, OnDestroy {
  protected readonly state = inject(AppStateService);
  private readonly companion = inject(CompanionService);
  protected readonly selectedGameSha256 = signal('');
  protected readonly profiles = signal<CompanionProfile[]>([]);
  protected readonly selectedProfileId = signal('');
  protected readonly historyEnabled = signal(false);
  protected readonly dialogs = signal<CompanionDialog[]>([]);
  protected readonly selectedDialogId = signal(0);
  protected readonly question = signal('');
  protected readonly messages = signal<CompanionMessage[]>([]);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly savedTokens = signal<string[]>([]);
  protected readonly localProviderEnabled = signal(false);
  protected readonly includeConversationHistory = signal(false);
  protected readonly localModels = signal<string[]>([]);
  protected readonly selectedLocalModel = signal('');
  protected readonly loadingLocalModels = signal(false);
  protected readonly pendingLocalRequest = signal<PendingCompanionLocalRequest | null>(null);
  private activeLocalRequestId: string | null = null;
  protected readonly selectedDialog = computed(
    () => this.dialogs().find((dialog) => dialog.id === this.selectedDialogId()) ?? null,
  );
  protected readonly sourceText = computed(() => {
    const dialog = this.selectedDialog();
    return dialog?.correctedText ?? dialog?.rawText ?? '';
  });

  async ngOnInit(): Promise<void> {
    try {
      const profiles = await this.companion.profiles();
      this.profiles.set(profiles);
      this.selectedProfileId.set(profiles[0]?.id ?? '');
    } catch (error) {
      this.showError(error);
    }
    const game = this.state.activeGame() ?? this.state.games()[0];
    if (game) {
      this.selectedGameSha256.set(game.sha256);
      await this.loadDialogs(game.sha256);
    }
  }

  protected async selectGame(event: Event): Promise<void> {
    this.cancelLocalRequest();
    this.pendingLocalRequest.set(null);
    const sha256 = (event.target as HTMLSelectElement).value;
    this.selectedGameSha256.set(sha256);
    this.selectedDialogId.set(0);
    this.messages.set([]);
    await this.loadDialogs(sha256);
    this.loadPersistedHistory();
  }

  protected selectProfile(event: Event): void {
    this.cancelLocalRequest();
    this.pendingLocalRequest.set(null);
    this.selectedProfileId.set((event.target as HTMLSelectElement).value);
    this.messages.set([]);
    this.loadPersistedHistory();
  }

  protected setHistoryEnabled(event: Event): void {
    const enabled = (event.target as HTMLInputElement).checked;
    this.historyEnabled.set(enabled);
    if (!enabled) return;
    const currentMessages = this.messages();
    this.loadPersistedHistory();
    if (currentMessages.length) {
      this.messages.update((stored) => [...stored, ...currentMessages].slice(-50));
    }
    this.persistHistory();
  }

  protected selectDialog(event: Event): void {
    this.pendingLocalRequest.set(null);
    this.selectedDialogId.set(Number((event.target as HTMLSelectElement).value));
  }

  protected setLocalProviderEnabled(event: Event): void {
    const enabled = (event.target as HTMLInputElement).checked;
    this.localProviderEnabled.set(enabled);
    this.pendingLocalRequest.set(null);
    if (!enabled) this.cancelLocalRequest();
  }

  protected setIncludeConversationHistory(event: Event): void {
    this.includeConversationHistory.set((event.target as HTMLInputElement).checked);
    this.pendingLocalRequest.set(null);
  }

  protected setLocalModel(event: Event): void {
    this.selectedLocalModel.set((event.target as HTMLSelectElement).value);
    this.pendingLocalRequest.set(null);
  }

  protected async loadLocalModels(): Promise<void> {
    if (this.loadingLocalModels() || !this.localProviderEnabled()) return;
    this.loadingLocalModels.set(true);
    this.error.set('');
    try {
      const models = await this.companion.localModels();
      this.localModels.set(models);
      if (!models.includes(this.selectedLocalModel())) {
        this.selectedLocalModel.set(models[0] ?? '');
      }
      if (!models.length) this.error.set('Nenhum modelo local do Ollama foi encontrado.');
    } catch (error) {
      this.showError(error);
    } finally {
      this.loadingLocalModels.set(false);
    }
  }

  protected setQuestion(event: Event): void {
    this.question.set((event.target as HTMLTextAreaElement).value);
  }

  protected async ask(): Promise<void> {
    const query = this.question().trim();
    const dialog = this.selectedDialog();
    const gameSha256 = this.selectedGameSha256();
    if (!query || query.length > 300 || !dialog || this.busy()) return;
    if (this.localProviderEnabled()) {
      await this.prepareLocalChat(query, dialog, gameSha256);
      return;
    }
    this.busy.set(true);
    this.error.set('');
    const userMessage: CompanionMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      text: query,
      citations: [],
      suggestions: [],
    };
    this.messages.update((current) => [...current, userMessage].slice(-50));
    this.persistHistory();
    this.question.set('');
    try {
      const phrase = this.sourceText();
      const [tokens, grammar, recentDialogs] = await Promise.all([
        this.companion.analyze(phrase),
        this.companion.grammar(phrase),
        this.companion.recentDialogs(gameSha256),
      ]);
      const context = await this.companion.context(gameSha256, dialog.id, query).catch(() => null);
      const contentTokens = tokens.filter(
        (token) =>
          token.lemma &&
          token.reading &&
          /^(名詞|動詞|形容詞|副詞)/u.test(token.partOfSpeech ?? ''),
      );
      const uniqueContentTokens = [
        ...new Map(
          contentTokens.map((token) => [`${token.lemma}\u0000${token.reading}`, token]),
        ).values(),
      ];
      const dictionaryHits = await Promise.all(
        uniqueContentTokens.slice(0, 3).map(async (token) => ({
          token,
          words: await this.companion.dictionary(token.lemma ?? token.surface).catch(() => []),
        })),
      );
      const wordEntries = dictionaryHits.flatMap(({ token, words }) => {
        const word = words[0];
        const gloss = word?.glosses.flatMap((item) => item.definitions)[0];
        return word && gloss
          ? [`${token.surface}${token.reading ? `（${token.reading}）` : ''}: ${gloss}`]
          : [];
      });
      const target = contentTokens[0]?.lemma ?? contentTokens[0]?.surface ?? '';
      const occurrenceCount = target
        ? recentDialogs.filter((item) => (item.correctedText ?? item.rawText).includes(target))
            .length
        : 0;
      const citations: CompanionCitation[] = [
        {
          label: `Diálogo #${dialog.id}`,
          route: '/analysis',
          queryParams: { gameSha256, dialogId: dialog.id },
          sourceType: 'dialog',
        },
      ];
      if (wordEntries.length)
        citations.push({
          label: 'Dicionário local',
          route: '/vocabulary',
          queryParams: {},
          sourceType: 'dictionary',
        });
      if (grammar.matches.length)
        citations.push({
          label: 'Laboratório de gramática',
          route: '/grammar',
          queryParams: {},
          sourceType: 'grammar',
        });
      for (const id of context?.dialogIds ?? []) {
        if (
          id === dialog.id ||
          citations.some((citation) => citation.queryParams['dialogId'] === id)
        )
          continue;
        citations.push({
          label: `Contexto local · diálogo #${id}`,
          route: '/analysis',
          queryParams: { gameSha256, dialogId: id },
          sourceType: 'story-context',
        });
      }
      const answer = [
        `Consulta local determinística para o texto ${phrase ? 'selecionado' : 'disponível'}. Não foi enviado a um modelo de IA.`,
        wordEntries.length
          ? `Vocabulário encontrado no dicionário: ${wordEntries.join('; ')}.`
          : 'O dicionário local não retornou definição para os termos analisados.',
        grammar.matches.length
          ? `Padrões gramaticais candidatos: ${grammar.matches.map((match) => `${match.original} — ${match.alternativesPtBr.join(' / ')}`).join('; ')}.`
          : 'Nenhum padrão do catálogo local foi identificado; isso não prova ausência de gramática.',
        target
          ? `O lema “${target}” aparece em ${occurrenceCount} dos últimos ${recentDialogs.length} diálogos capturados deste jogo.`
          : '',
        context?.text
          ? `Notas de contexto do jogo até este diálogo:\n${context.text}`
          : 'Não há notas contextuais compatíveis com este diálogo e sessão.',
        'As análises morfológica e gramatical são heurísticas e podem errar; confira as fontes antes de estudar o resultado.',
      ]
        .filter(Boolean)
        .join('\n\n');
      const assistantMessage: CompanionMessage = {
        id: crypto.randomUUID(),
        role: 'assistant',
        text: answer,
        provider: 'deterministic',
        citations,
        suggestions: uniqueContentTokens.slice(0, 8),
      };
      this.messages.update((current) => [...current, assistantMessage].slice(-50));
      this.persistHistory();
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
      this.persistHistory();
    } finally {
      this.busy.set(false);
    }
  }

  protected async sendLocalChat(): Promise<void> {
    const request = this.pendingLocalRequest();
    if (
      !request ||
      this.busy() ||
      !this.localProviderEnabled() ||
      request.gameSha256 !== this.selectedGameSha256() ||
      request.profileId !== (this.selectedProfileId() || null) ||
      request.dialogId !== this.selectedDialogId()
    ) {
      this.pendingLocalRequest.set(null);
      return;
    }
    if (
      !window.confirm(
        `Enviar a prévia exibida ao modelo local “${request.model}” em 127.0.0.1? O envio inclui a pergunta, o diálogo #${request.dialogId}, notas compatíveis e ${request.turns.length - 1} turnos anteriores${this.includeConversationHistory() ? ' (histórico autorizado nesta tela)' : ''}. Nenhum servidor remoto será chamado.`,
      )
    ) {
      return;
    }

    this.pendingLocalRequest.set(null);
    this.question.set('');
    this.error.set('');
    this.busy.set(true);
    this.activeLocalRequestId = request.requestId;
    const userMessage: CompanionMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      text: request.question,
      citations: [],
      suggestions: [],
    };
    const assistantId = crypto.randomUUID();
    const assistantMessage: CompanionMessage = {
      id: assistantId,
      role: 'assistant',
      text: '',
      provider: 'ollama-local',
      model: request.model,
      citations: request.citations,
      suggestions: [],
    };
    this.messages.update((current) => [...current, userMessage, assistantMessage].slice(-50));
    this.persistHistory();
    try {
      const result = await this.companion.chatLocally(
        request.model,
        request.requestId,
        request.turns,
        (chunk) => {
          if (this.activeLocalRequestId !== request.requestId) return;
          this.messages.update((current) =>
            current.map((message) =>
              message.id === assistantId ? { ...message, text: message.text + chunk } : message,
            ),
          );
        },
      );
      if (this.activeLocalRequestId === request.requestId) {
        this.messages.update((current) =>
          current.map((message) =>
            message.id === assistantId
              ? {
                  ...message,
                  text: result.text,
                  model: result.model,
                  providerVersion: result.providerVersion,
                }
              : message,
          ),
        );
      }
    } catch (error) {
      if (this.activeLocalRequestId === request.requestId) this.showError(error);
    } finally {
      if (this.activeLocalRequestId === request.requestId) {
        this.activeLocalRequestId = null;
        this.busy.set(false);
        this.persistHistory();
      }
    }
  }

  protected cancelLocalChat(): void {
    this.cancelLocalRequest();
  }

  protected cancelLocalPreview(): void {
    this.pendingLocalRequest.set(null);
  }

  protected assistantLabel(message: CompanionMessage): string {
    return message.provider === 'ollama-local'
      ? `Ollama local · ${message.model ?? 'resposta'}`
      : 'Consulta local';
  }

  ngOnDestroy(): void {
    this.cancelLocalRequest();
  }

  protected async saveSuggestion(token: CompanionToken): Promise<void> {
    const dialog = this.selectedDialog();
    const sha256 = this.selectedGameSha256();
    if (!dialog || !sha256) return;
    try {
      await this.companion.saveVocabulary(sha256, token, this.sourceText(), dialog.id);
      this.savedTokens.update((items) => [
        ...items,
        `${dialog.id}:${token.lemma ?? token.surface}`,
      ]);
      await this.state.refreshVocabulary();
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  protected suggestionSaved(token: CompanionToken, dialogId: number): boolean {
    return this.savedTokens().includes(`${dialogId}:${token.lemma ?? token.surface}`);
  }

  protected clearHistory(): void {
    this.cancelLocalRequest();
    this.pendingLocalRequest.set(null);
    this.messages.set([]);
    this.removePersistedHistory();
    this.error.set('');
    this.savedTokens.set([]);
  }

  protected exportHistory(): void {
    const profileId = this.selectedProfileId();
    const gameSha256 = this.selectedGameSha256();
    if (!profileId || !gameSha256 || !this.messages().length) return;
    const payload = {
      format: 'kotobaboy-companion-history',
      version: 1,
      profileId,
      gameSha256,
      messages: this.messages(),
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }),
    );
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'kotobaboy-companion-history.json';
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  private loadPersistedHistory(): void {
    if (!this.historyEnabled()) return;
    const key = this.historyKey();
    if (!key) {
      this.messages.set([]);
      return;
    }
    try {
      this.messages.set(readCompanionHistory(window.localStorage, key));
    } catch {
      this.error.set('O armazenamento local do histórico não está disponível.');
    }
  }

  private async prepareLocalChat(
    query: string,
    dialog: CompanionDialog,
    gameSha256: string,
  ): Promise<void> {
    const model = this.selectedLocalModel();
    if (!model || !this.localModels().includes(model)) {
      this.error.set('Carregue e selecione um modelo local antes de preparar a consulta.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    this.pendingLocalRequest.set(null);
    try {
      const context = await this.companion.context(gameSha256, dialog.id, query).catch(() => null);
      const currentPrompt = buildCompanionLocalPrompt(
        query,
        dialog.id,
        this.sourceText(),
        context?.dialogIds ?? [],
        context?.text ?? '',
      );
      const turns = buildCompanionLocalTurns(
        this.messages(),
        currentPrompt,
        this.includeConversationHistory(),
      );
      const citations: CompanionCitation[] = [
        {
          label: `Diálogo #${dialog.id}`,
          route: '/analysis',
          queryParams: { gameSha256, dialogId: dialog.id },
          sourceType: 'dialog',
        },
        ...(context?.dialogIds ?? [])
          .filter((id) => id !== dialog.id)
          .slice(0, 8)
          .map((id) => ({
            label: `Contexto local · diálogo #${id}`,
            route: '/analysis',
            queryParams: { gameSha256, dialogId: id },
            sourceType: 'story-context' as const,
          })),
      ];
      this.pendingLocalRequest.set({
        requestId: crypto.randomUUID(),
        model,
        gameSha256,
        profileId: this.selectedProfileId() || null,
        dialogId: dialog.id,
        question: query,
        turns,
        citations,
      });
    } catch (error) {
      this.showError(error);
    } finally {
      this.busy.set(false);
    }
  }

  private cancelLocalRequest(): void {
    const requestId = this.activeLocalRequestId;
    if (!requestId) return;
    this.activeLocalRequestId = null;
    this.busy.set(false);
    void this.companion.cancelLocalChat(requestId).catch(() => undefined);
  }

  private persistHistory(): void {
    if (!this.historyEnabled()) return;
    const key = this.historyKey();
    if (!key) return;
    try {
      if (!writeCompanionHistory(window.localStorage, key, this.messages())) {
        this.error.set(
          'O histórico ultrapassou o limite local de armazenamento. Exporte ou limpe a conversa.',
        );
      }
    } catch {
      this.error.set('O armazenamento local do histórico não está disponível.');
    }
  }

  private removePersistedHistory(): void {
    const key = this.historyKey();
    if (!key) return;
    try {
      window.localStorage.removeItem(key);
    } catch {
      this.error.set('Não foi possível apagar o histórico deste perfil e jogo.');
    }
  }

  private historyKey(): string {
    const profileId = this.selectedProfileId();
    const gameSha256 = this.selectedGameSha256();
    return profileId && gameSha256 ? companionHistoryKey(profileId, gameSha256) : '';
  }

  private async loadDialogs(gameSha256: string): Promise<void> {
    try {
      const dialogs = await this.companion.recentDialogs(gameSha256);
      this.dialogs.set(dialogs);
      this.selectedDialogId.set(dialogs[0]?.id ?? 0);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  private showError(error: unknown): void {
    this.error.set(error instanceof Error ? error.message : String(error));
  }
}
