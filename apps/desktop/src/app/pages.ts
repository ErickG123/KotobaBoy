import { AfterViewInit, Component, ElementRef, HostListener, OnDestroy, OnInit, ViewChild, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { createOcrCanvas, type OcrPreprocessing } from './ocr-image';

type GameSummary = { sha256: string; platform: string; fileName: string; sizeBytes: number; available: boolean };

export type GamepadAction = GameKeyAction;
export type GamepadButtonBindings = Record<GamepadAction, number>;

export const DEFAULT_GAMEPAD_BUTTON_BINDINGS: GamepadButtonBindings = {
  a: 0, b: 1, select: 8, start: 9, right: 15, left: 14, up: 12, down: 13, l: 4, r: 5,
};

export function mapGamepadToKeys(
  gamepad: Pick<Gamepad, 'buttons' | 'axes'>,
  platform: string,
  bindings: GamepadButtonBindings = DEFAULT_GAMEPAD_BUTTON_BINDINGS,
): number {
  let keys = 0;
  const actions: GameKeyAction[] = ['a', 'b', 'start', 'select', 'right', 'left', 'up', 'down'];
  if (platform.toLowerCase() === 'gba') actions.push('l', 'r');
  for (const action of actions) {
    if (gamepad.buttons[bindings[action]]?.pressed) keys |= GAME_KEY_BITS[action];
  }
  if ((gamepad.axes[0] ?? 0) < -0.5) keys |= 1 << 5;
  if ((gamepad.axes[0] ?? 0) > 0.5) keys |= 1 << 4;
  if ((gamepad.axes[1] ?? 0) < -0.5) keys |= 1 << 6;
  if ((gamepad.axes[1] ?? 0) > 0.5) keys |= 1 << 7;
  return keys;
}

export function combineInputMasks(keyboardKeys: number, gamepadKeys: number, windowFocused: boolean): number {
  return keyboardKeys | (windowFocused ? gamepadKeys : 0);
}

export type GameKeyAction = 'right' | 'left' | 'up' | 'down' | 'a' | 'b' | 'start' | 'select' | 'l' | 'r';
export type GameKeyBindings = Record<GameKeyAction, string>;

export const DEFAULT_GAME_KEY_BINDINGS: GameKeyBindings = {
  right: 'ArrowRight', left: 'ArrowLeft', up: 'ArrowUp', down: 'ArrowDown',
  a: 'KeyZ', b: 'KeyX', start: 'Enter', select: 'Backspace', l: 'KeyA', r: 'KeyS',
};

export function rebindGameKey(bindings: GameKeyBindings, action: GameKeyAction, code: string): GameKeyBindings {
  const previousCode = bindings[action];
  const displacedAction = (Object.keys(bindings) as GameKeyAction[]).find(key => bindings[key] === code);
  const updated = { ...bindings, [action]: code };
  if (displacedAction && displacedAction !== action) updated[displacedAction] = previousCode;
  return updated;
}

export function rebindGamepadButton(bindings: GamepadButtonBindings, action: GamepadAction, button: number): GamepadButtonBindings {
  const previousButton = bindings[action];
  const displacedAction = (Object.keys(bindings) as GamepadAction[]).find(key => bindings[key] === button);
  const updated = { ...bindings, [action]: button };
  if (displacedAction && displacedAction !== action) updated[displacedAction] = previousButton;
  return updated;
}

const GAME_KEY_BITS: Record<GameKeyAction, number> = {
  a: 1 << 0, b: 1 << 1, start: 1 << 2, select: 1 << 3,
  right: 1 << 4, left: 1 << 5, up: 1 << 6, down: 1 << 7, l: 1 << 8, r: 1 << 9,
};

function readGameKeyBindings(): GameKeyBindings {
  try {
    const stored = localStorage.getItem('kotobaboy.game-key-bindings.v1');
    if (!stored) return { ...DEFAULT_GAME_KEY_BINDINGS };
    const parsed = JSON.parse(stored) as Partial<GameKeyBindings>;
    const bindings = { ...DEFAULT_GAME_KEY_BINDINGS };
    for (const action of Object.keys(bindings) as GameKeyAction[]) {
      if (typeof parsed[action] === 'string' && parsed[action]) bindings[action] = parsed[action];
    }
    return bindings;
  } catch { return { ...DEFAULT_GAME_KEY_BINDINGS }; }
}

function readGamepadButtonBindings(): GamepadButtonBindings {
  try {
    const stored = localStorage.getItem('kotobaboy.gamepad-button-bindings.v1');
    if (!stored) return { ...DEFAULT_GAMEPAD_BUTTON_BINDINGS };
    const parsed = JSON.parse(stored) as Partial<GamepadButtonBindings>;
    const bindings = { ...DEFAULT_GAMEPAD_BUTTON_BINDINGS };
    for (const action of Object.keys(bindings) as GamepadAction[]) {
      if (Number.isInteger(parsed[action]) && parsed[action]! >= 0 && parsed[action]! < 32) bindings[action] = parsed[action]!;
    }
    return bindings;
  } catch { return { ...DEFAULT_GAMEPAD_BUTTON_BINDINGS }; }
}

function readBooleanPreference(key: string, fallback: boolean): boolean {
  try {
    const stored = localStorage.getItem(key);
    return stored === null ? fallback : stored === 'true';
  } catch { return fallback; }
}

export interface PcmPacket {
  sampleRate: number;
  frameCount: number;
  view: DataView;
  dataOffset: number;
}

export interface JapaneseTokenSummary {
  surface: string;
  dictionaryVersion: string;
  startByte: number;
  endByte: number;
  startUtf16: number;
  endUtf16: number;
  lemma: string | null;
  reading: string | null;
  partOfSpeech: string | null;
  conjugationType: string | null;
  conjugationForm: string | null;
  grammarHints: Array<{ ruleId: string; descriptionPtBr: string; rulesetVersion: string }>;
  estimatedJlpt: string | null;
}

interface OcrCaptureMetadata {
  cropSha256: string;
  roiX: number;
  roiY: number;
  roiWidth: number;
  roiHeight: number;
  frameWidth: number;
  frameHeight: number;
  preprocessing: OcrPreprocessing;
  ocrElapsedMs: number;
}

export function parsePcmPacket(buffer: ArrayBuffer): PcmPacket | null {
  if (buffer.byteLength < 4) return null;
  const view = new DataView(buffer);
  const sampleRate = view.getUint32(0, true);
  const sampleBytes = buffer.byteLength - 4;
  if (sampleRate < 8_000 || sampleRate > 192_000 || sampleBytes % 4 !== 0) return null;
  return { sampleRate, frameCount: sampleBytes / 4, view, dataOffset: 4 };
}

@Component({ selector: 'app-library-page', imports: [RouterLink], template: `
  <section class="page-wrap">
    <div class="page-heading"><div><div class="eyebrow"><span class="eyebrow-line"></span> SUA JORNADA COMEÇA AQUI</div><h1>Aprenda japonês <em>jogando.</em></h1><p class="lede">Volte ao seu jogo, capture uma fala e transforme cada cena em uma nova descoberta.</p></div><div class="season-stamp"><span>学</span><small>STUDY<br>SESSION</small></div></div>
    <div class="welcome-strip"><div class="strip-mark">こんにちは</div><div><strong>Um passo de cada vez.</strong><span>Suas sessões, palavras e anotações ficam guardadas neste dispositivo.</span></div><span class="strip-spark">✳</span></div>
    <div class="section-heading"><div><span class="section-kicker">SEU ESPAÇO</span><h2>Continue de onde parou</h2></div><span class="section-note">SUA BIBLIOTECA · 0 JOGOS</span></div>
    <div class="empty-library"><div class="empty-illustration" aria-hidden="true"><div class="orbit orbit-one"></div><div class="orbit orbit-two"></div><div class="game-card"><div class="game-screen"><span class="pixel-sun"></span><span class="pixel-hill hill-one"></span><span class="pixel-hill hill-two"></span><span class="pixel-speech">やあ!</span></div><div class="game-slots"><i></i><i></i><i></i></div><div class="game-button"></div></div><span class="spark spark-a">✳</span><span class="spark spark-b">✦</span><span class="kana-float">ことば</span></div><div class="empty-copy"><span class="empty-tag"><i></i> PRONTO PARA COMEÇAR</span><h3>Sua próxima aventura<br>começa com um jogo.</h3><p>Adicione uma ROM que você possui. O KotobaBoy identifica o jogo localmente e mantém seus arquivos no lugar.</p><a class="primary-button" routerLink="/emulator"><span>＋</span> Abrir biblioteca de jogos</a><small class="privacy-note"><svg viewBox="0 0 16 16"><path d="M8 14s5-2.5 5-6.5V3.8L8 1.5 3 3.8v3.7C3 11.5 8 14 8 14Z"/><path d="m6 7.5 1.3 1.3L10 6"/></svg> Apenas arquivos que você selecionar. Sem uploads.</small></div></div>
    <div class="lower-grid"><article class="lower-card study-card"><span class="card-icon green-icon"><svg viewBox="0 0 24 24"><path d="M5 4h14v16H5zM8 8h8M8 12h6M8 16h5"/></svg></span><div><span class="section-kicker">SEU VOCABULÁRIO</span><h3>Nenhuma palavra salva ainda</h3><p>Guarde palavras das suas cenas favoritas para rever depois.</p></div><span class="card-arrow">↗</span></article><article class="lower-card rhythm-card"><span class="card-icon gold-icon"><svg viewBox="0 0 24 24"><path d="M4 16.5 9 11l3 3 7-8"/><path d="M14 6h5v5"/><path d="M4 20h16"/></svg></span><div><span class="section-kicker">SEU RITMO</span><h3>Uma sessão já conta</h3><p>Não precisa correr. A consistência aparece com o tempo.</p></div><span class="rhythm-bars"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span></article></div>
  </section>`, styles: [`
    :host{display:block}.page-wrap{max-width:1120px;margin:0 auto;padding:32px 0 18px}.page-heading{display:flex;justify-content:space-between;align-items:center}.eyebrow,.section-kicker{color:#89968f;font-size:9px;font-weight:750;letter-spacing:1.1px}.eyebrow{display:flex;align-items:center;gap:8px}.eyebrow-line{width:18px;height:1px;background:#88a99a}h1{margin:12px 0 7px;color:#1b2d26;font-size:30px;font-weight:650;letter-spacing:-1.1px}h1 em{color:#47826d;font-style:normal}.lede{margin:0;color:#89958f;font-size:12px}.season-stamp{display:flex;align-items:center;gap:8px;padding:8px 12px;border:1px solid #e7ece9;border-radius:9px;background:#fff}.season-stamp span{color:#b69b51;font:22px 'Yu Gothic','Meiryo',sans-serif}.season-stamp small{color:#93a099;font-size:7px;line-height:1.4;letter-spacing:.8px;font-weight:700}.welcome-strip{position:relative;display:flex;align-items:center;gap:14px;overflow:hidden;margin-top:23px;padding:15px 19px;border:1px solid #e4ebe7;border-radius:10px;background:linear-gradient(100deg,#f1f6f2,#fbfcfa 66%,#f7f8f2)}.strip-mark{color:#5b8b75;font:15px 'Yu Gothic','Meiryo',sans-serif;letter-spacing:1px}.welcome-strip strong,.welcome-strip span:not(.strip-mark){display:block}.welcome-strip strong{color:#43564c;font-size:11px}.welcome-strip div:nth-child(2) span{margin-top:4px;color:#89958f;font-size:10px}.strip-spark{position:absolute;right:22px;color:#bfd1c5;font-size:20px}.section-heading{display:flex;align-items:end;justify-content:space-between;margin:26px 2px 11px}.section-heading h2{margin:5px 0 0;color:#273a32;font-size:16px;letter-spacing:-.25px}.section-note{padding-bottom:2px;color:#a0aaa5;font-size:8px;letter-spacing:.8px;font-weight:700}.empty-library{min-height:260px;display:grid;grid-template-columns:1.05fr 1fr;align-items:center;overflow:hidden;border:1px solid #e8edeb;border-radius:12px;background:#fff}.empty-illustration{height:260px;position:relative;display:grid;place-items:center;background:radial-gradient(ellipse at 50% 58%,#edf4ef 0,#f7faf8 48%,#fff 75%)}.orbit{position:absolute;width:220px;height:130px;border:1px solid #dce8e0;border-radius:50%;transform:rotate(-17deg)}.orbit-two{width:195px;height:105px;transform:rotate(28deg);border-color:#e6ece6}.game-card{position:relative;z-index:1;width:146px;height:174px;padding:12px 11px;border:1px solid #b7c4bd;border-radius:14px;background:linear-gradient(140deg,#d8e0db,#f8faf8 46%,#ccd6cf);box-shadow:0 16px 28px #44655620, inset 0 0 0 2px #fff;transform:rotate(-5deg)}.game-screen{position:relative;height:102px;overflow:hidden;border:5px solid #293b36;border-radius:7px;background:#bfd8b6;image-rendering:pixelated}.pixel-sun{position:absolute;top:14px;right:18px;width:16px;height:16px;border-radius:50%;background:#f5e3a3;box-shadow:0 0 0 5px #f5e3a32e}.pixel-hill{position:absolute;bottom:-2px;width:100px;height:36px;background:#75a58a;clip-path:polygon(0 100%,30% 18%,48% 70%,68% 0,100% 100%)}.hill-two{left:45px;background:#4b8168;opacity:.85}.pixel-speech{position:absolute;left:8px;top:13px;color:#344b3f;font:12px 'Yu Gothic','Meiryo',sans-serif}.game-slots{display:flex;justify-content:center;gap:7px;margin-top:9px}.game-slots i{width:4px;height:4px;border-radius:50%;background:#8b9991}.game-button{position:absolute;right:15px;bottom:14px;width:24px;height:8px;border-radius:6px;background:#a6b2ab;transform:rotate(-25deg)}.spark{position:absolute;color:#cfb96e}.spark-a{top:48px;right:25%;font-size:14px}.spark-b{bottom:57px;left:18%;font-size:12px}.kana-float{position:absolute;right:17%;bottom:44px;color:#8db09d;font:12px 'Yu Gothic','Meiryo',sans-serif;letter-spacing:2px}.empty-copy{padding:24px 38px 24px 13px}.empty-tag{display:inline-flex;align-items:center;gap:7px;padding:5px 8px;border-radius:5px;background:#edf5ef;color:#648873;font-size:8px;font-weight:750;letter-spacing:.6px}.empty-tag i{width:5px;height:5px;border-radius:50%;background:#6eaa7d}.empty-copy h3{margin:12px 0 7px;color:#23372e;font-size:22px;line-height:1.2;letter-spacing:-.65px;font-weight:650}.empty-copy p{max-width:340px;margin:0;color:#84918a;font-size:10px;line-height:1.6}.primary-button{display:inline-flex;align-items:center;gap:8px;margin-top:16px;padding:10px 14px;border:0;border-radius:7px;background:#174b3d;color:#fff;text-decoration:none;font-size:10px;font-weight:700;box-shadow:0 4px 10px #174b3d20;transition:background .15s,transform .15s}.primary-button:hover{background:#23634f;transform:translateY(-1px)}.primary-button span{font-size:15px;font-weight:400;line-height:10px}.privacy-note{display:flex;align-items:center;gap:5px;margin-top:11px;color:#9aa49f;font-size:8px}.privacy-note svg{width:12px;height:12px;fill:none;stroke:#8caa98;stroke-width:1.3;stroke-linecap:round;stroke-linejoin:round}.lower-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:13px}.lower-card{position:relative;display:flex;align-items:flex-start;gap:12px;min-height:102px;padding:15px 16px;border:1px solid #e8edeb;border-radius:10px;background:#fff}.card-icon{width:30px;height:30px;flex:none;display:grid;place-items:center;border-radius:8px}.card-icon svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}.green-icon{background:#edf4ef;color:#56806b}.gold-icon{background:#f6f1e4;color:#a38a4a}.lower-card h3{margin:6px 0 4px;color:#34453d;font-size:11px;font-weight:700}.lower-card p{margin:0;color:#929d97;font-size:9px;line-height:1.5}.card-arrow{margin-left:auto;color:#a7b2ab;font-size:14px}.rhythm-bars{display:flex;align-items:end;gap:3px;height:25px;margin:0 0 0 auto}.rhythm-bars i{width:4px;border-radius:3px;background:#d8e5dc}.rhythm-bars i:nth-child(2){height:10px}.rhythm-bars i:nth-child(3){height:16px}.rhythm-bars i:nth-child(4){height:12px}.rhythm-bars i:nth-child(5){height:21px}.rhythm-bars i:nth-child(6){height:15px}.rhythm-bars i:nth-child(7){height:23px;background:#bed6c4}@media(max-width:900px){.page-wrap{padding-top:25px}.empty-library{grid-template-columns:.85fr 1fr}.empty-copy{padding-right:20px}.empty-copy h3{font-size:19px}}@media(max-width:650px){.page-heading{align-items:flex-start}.season-stamp{display:none}h1{font-size:25px}.lede{max-width:300px;line-height:1.5}.section-note{font-size:7px}.empty-library{grid-template-columns:1fr}.empty-illustration{height:170px}.game-card{transform:scale(.78) rotate(-5deg)}.empty-copy{text-align:center;padding:4px 20px 24px}.empty-copy p{margin:auto}.privacy-note{justify-content:center}.lower-grid{grid-template-columns:1fr}.welcome-strip{padding:12px}.strip-spark{display:none}}
  `] })
export class LibraryPage {}

@Component({ selector: 'app-emulator-page', template: `
  <section class="simple-page">
    <span class="section-kicker">BIBLIOTECA LOCAL</span><h1>Seus jogos</h1>
    <p>Selecione uma ROM que você possui para iniciar uma sessão local.</p>
    <button class="select-button" type="button" (click)="pickRom()" [disabled]="busy() || dialogSaving() || !desktop()">{{ busy() ? 'Abrindo jogo…' : 'Selecionar arquivo de jogo' }}</button>
    @if (games().length) { <div class="game-list"><h2>Jogos neste dispositivo</h2>@for (game of games(); track game.sha256) { <article class="game-row"><div><strong>{{ game.fileName }}</strong><span>{{ game.platform.toUpperCase() }} · {{ game.sizeBytes }} bytes · {{ game.available ? 'arquivo disponível' : 'arquivo movido ou ausente' }}</span></div>@if (game.available) { <button type="button" (click)="launchGame(game.sha256)" [disabled]="busy() || dialogSaving()">Abrir</button> }<button type="button" (click)="removeGame(game.sha256)" [disabled]="busy() || dialogSaving()">Remover da biblioteca</button></article> }</div> }
    @if (!desktop()) { <div class="notice"><strong>Prévia web</strong><span>O seletor de arquivos e o runtime estão disponíveis apenas no aplicativo desktop.</span></div> }
    @if (error()) { <div class="notice error"><strong>Não foi possível carregar a ROM</strong><span>{{ error() }}</span></div> }
    @if (rom()) { <div class="notice loaded"><strong>ROM carregada no runtime mGBA</strong><span>{{ rom()!.platform.toUpperCase() }} · SHA-256 {{ rom()!.sha256 }} · {{ rom()!.sizeBytes }} bytes</span></div> }
    @if (rom()) { <div class="player"><div class="screen-stage" (pointerdown)="beginCrop($event)" (pointermove)="moveCrop($event)" (pointerup)="endCrop($event)" (pointercancel)="cancelCrop()"><canvas #screen aria-label="Tela do jogo" width="240" height="160"></canvas>@if (crop()) { <div class="crop-selection" [style.left.%]="crop()!.left" [style.top.%]="crop()!.top" [style.width.%]="crop()!.width" [style.height.%]="crop()!.height"></div> }</div><div class="player-controls"><button type="button" (click)="togglePause()">{{ paused() ? 'Continuar' : 'Pausar' }}</button><button type="button" (click)="toggleFullscreen()">{{ fullscreen() ? 'Sair da tela cheia' : 'Tela cheia' }}</button><button type="button" (click)="resetGame()">Reiniciar</button><button type="button" (click)="toggleKeyConfig()">Configurar teclado</button><button type="button" (click)="toggleAudioMute()" [attr.aria-pressed]="audioMuted()">{{ audioMuted() ? 'Ativar audio' : 'Silenciar audio' }}</button><label class="volume-control">Volume <input type="range" min="0" max="1" step="0.05" [value]="audioVolume()" (input)="setAudioVolume($event)" aria-label="Volume do jogo"></label><button type="button" (click)="saveState()">Salvar estado</button><button type="button" (click)="loadState()">Carregar estado</button><label class="ocr-preprocessing">Pre-processamento <select [value]="ocrPreprocessing()" (change)="setOcrPreprocessing($event)" aria-label="Pre-processamento OCR"><option value="original">Original</option><option value="nearest-2x">Nearest neighbor 2x</option><option value="nearest-4x">Nearest neighbor 4x</option><option value="nearest-6x">Nearest neighbor 6x</option><option value="gray-contrast-4x">Cinza e contraste 4x</option><option value="threshold-4x">Limiar preto e branco 4x</option></select></label><button type="button" (click)="recognizeCrop()" [disabled]="!crop() || !ocrReady() || ocrBusy() || dialogSaving()">{{ ocrBusy() ? 'Lendo...' : 'Ler regiao' }}</button><label class="pause-capture"><input type="checkbox" [checked]="pauseOnCapture()" (change)="setPauseOnCapture($event)"> Pausar ao capturar</label>@if (ocrBusy()) { <button type="button" (click)="cancelOcr()">Cancelar OCR</button> }<span>{{ ocrReady() ? 'OCR local pronto' : 'OCR local nao configurado' }}</span></div>@if (showKeyBindings()) { <div class="key-config" aria-label="Mapeamento do teclado">@for (action of keyActions; track action) { <button type="button" (click)="beginKeyRebind(action)" [attr.aria-label]="'Tecla para ' + keyActionLabel(action)">{{ keyActionLabel(action) }}: {{ pendingKeyAction() === action ? 'Pressione uma tecla...' : keyName(keyBindings()[action]) }}</button> }@for (action of keyActions; track action) { <label class="gamepad-map">{{ keyActionLabel(action) }} <select [value]="gamepadBindings()[action]" (change)="setGamepadBinding(action, $event)">@for (buttonIndex of gamepadButtonIndices; track buttonIndex) { <option [value]="buttonIndex">Botão {{ buttonIndex + 1 }}</option> }</select></label> }<button type="button" (click)="resetKeyBindings()">Restaurar teclado</button><button type="button" (click)="resetGamepadBindings()">Restaurar gamepad</button></div> }@if (ocrText() !== null) { <div class="ocr-result">Texto OCR; revise manualmente<textarea [value]="ocrText()" (input)="setOcrText($event)"></textarea><small>Ao salvar, o recorte original fica neste dispositivo; apagar o dialogo remove o arquivo local.</small><small>Modelo {{ ocrRevision() }}</small><label class="study-mode"><input type="checkbox" [checked]="immersionMode()" (change)="setImmersionMode($event)"> Modo imersao (ocultar traducao)</label>@if (immersionMode()) { <small>Modo imersao ativo: traducoes ocultas.</small> }@if (!immersionMode()) { <div><button type="button" (click)="loadTranslationModels()">Carregar modelos do Ollama local</button><label><input type="checkbox" (change)="setTranslationOptIn($event)"> Autorizo o envio somente deste texto japones ao Ollama neste dispositivo</label><label><input type="checkbox" [disabled]="!translationOptIn()" (change)="setTranslationContextOptIn($event)"> Incluir ate tres dialogos anteriores desta sessao; esse contexto tambem sera enviado ao Ollama local</label></div>@if (translationModels().length) { <select [value]="selectedTranslationModel()" (change)="selectTranslationModel($event)">@for (model of translationModels(); track model) { <option [value]="model">{{ model }}</option> }</select><button type="button" (click)="translateLocally()" [disabled]="!translationOptIn() || translationBusy()">Traduzir localmente</button>@if (translationBusy()) { <button type="button" (click)="cancelTranslation()">Cancelar tradução</button> } } }@if (dictionaryRelease()) { <small>Dicionario local: {{ dictionaryRelease() }}</small> }@else { <small>Dicionario JMdict/KANJIDIC2 nao instalado</small> }@if (kanjiInfo()) { <article class="dictionary-word"><strong>{{ kanjiInfo()!.literal }}</strong><small>KANJIDIC2 jlptLevel source: {{ kanjiInfo()!.misc?.jlptLevel ?? "unknown" }}</small>@for (group of kanjiInfo()!.readingMeaning?.groups ?? []; track $index) { <p>{{ group.readings.map(reading => reading.value).join(" / ") }}</p>@for (meaning of group.meanings; track $index) { <small>{{ meaning.lang || "en" }}: {{ meaning.value }} </small> } }</article> }@if (!immersionMode() && translation()) { <p>{{ translation()!.text }}<small>{{ translation()!.provider }} - {{ translation()!.model }} - {{ translation()!.providerVersion }}{{ translation()!.uncertain ? ' - incerto' : '' }}</small></p>@if (translation()!.context) { <small>Contexto usado: {{ translation()!.context }}</small> } }<button type="button" (click)="analyzeJapanese()" [disabled]="ocrText() === null">Analisar localmente</button><button type="button" (click)="saveDialog()" [disabled]="ocrText() === null || dialogSaving()">Salvar no historico de estudo</button><div class="token-list">@for (token of tokens(); track $index) { <span><button type="button" (click)="lookupDictionary(token.lemma || token.surface)"><b>{{ token.surface }}</b><small>{{ token.reading || token.lemma || token.partOfSpeech || "" }}</small><small>{{ token.partOfSpeech || "" }} {{ token.conjugationForm || "" }} - UTF-16 {{ token.startUtf16 }}:{{ token.endUtf16 }}</small>@for (hint of token.grammarHints; track hint.ruleId) { <small>{{ hint.descriptionPtBr }} ({{ hint.rulesetVersion }})</small> }<small>JLPT (estimativa): {{ token.estimatedJlpt || "sem fonte" }}</small><small>{{ token.dictionaryVersion }}</small></button><button type="button" (click)="lookupKanji(token.surface)">Kanji</button><button type="button" (click)="saveVocabularyToken(token)" [disabled]="!rom() || dialogSaving()">{{ savedVocabulary()[token.surface] ? 'Salva' : 'Salvar palavra' }}</button></span> }</div>@for (word of dictionaryResults(); track $index) { <article class="dictionary-word"><strong>{{ word.forms.join(" / ") }}</strong>@for (gloss of word.glosses; track $index) { <p><small>{{ gloss.language }}</small> {{ gloss.definitions.join("; ") }}</p> }</article> }</div> }</div> }
    <div class="notice"><strong>Importação privada</strong><span>O KotobaBoy abre somente o arquivo que você escolher e não copia nem envia a ROM.</span></div>
  </section>`, styles: [`
    :host{display:block}.simple-page{max-width:900px;margin:48px auto;padding:0 0 80px}.section-kicker{color:#89968f;font-size:9px;font-weight:750;letter-spacing:1.1px}h1{margin:12px 0 8px;color:#1b2d26;font-size:28px;font-weight:650;letter-spacing:-.8px}p{color:#89958f;font-size:12px}.select-button{margin-top:12px;padding:11px 15px;border:0;border-radius:7px;background:#174b3d;color:#fff;font-size:11px;font-weight:700;cursor:pointer}.select-button:disabled{opacity:.55;cursor:not-allowed}.notice{display:grid;gap:7px;margin-top:16px;padding:17px;border:1px solid #e8edeb;border-radius:10px;background:#fff}.notice strong{color:#40544a;font-size:12px}.notice span{color:#87938d;font-size:10px;line-height:1.6}.notice.error{border-color:#f0d5d0;background:#fff9f8}.notice.error strong{color:#9e5146}.notice.loaded{border-color:#d5e6d9;background:#f8fcf9}.player{margin-top:18px;overflow:hidden;border-radius:10px;background:#17241f;padding:20px}.screen-stage{position:relative;width:min(100%,960px);margin:auto;touch-action:none;cursor:crosshair}.screen-stage:fullscreen{display:grid;place-items:center;width:100vw;height:100vh;background:#101713}.screen-stage:fullscreen canvas{width:auto;height:auto;max-width:100vw;max-height:100vh;object-fit:contain}.crop-selection{position:absolute;border:2px solid #e8c66e;background:#e8c66e30;pointer-events:none}.player canvas{display:block;width:100%;height:auto;margin:auto;image-rendering:pixelated;image-rendering:crisp-edges;background:#101713}.player-controls button:disabled{opacity:.45;cursor:not-allowed}.ocr-result{display:grid;gap:7px;margin-top:12px;color:#d5e3da;font-size:11px}.token-list{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.token-list span{display:flex;padding:4px;border:1px solid #496157;border-radius:5px;background:#21362d}.token-list button{display:grid;padding:6px;border:0;background:transparent;color:#fff}.dictionary-word{padding:8px;border-top:1px solid #496157}.dictionary-word p{color:#d5e3da}.dictionary-word small{color:#a9bab0}.token-list span{display:grid;padding:6px;border:1px solid #496157;border-radius:5px}.token-list small{color:#a9bab0}.study-mode{display:flex;align-items:center;gap:6px}.ocr-result textarea{min-height:88px;padding:10px;border:1px solid #496157;border-radius:6px;background:#21362d;color:#fff;font:14px sans-serif}.player-controls{display:flex;align-items:center;gap:8px;margin-top:14px}.player-controls button{padding:8px 11px;border:1px solid #496157;border-radius:6px;background:#29463a;color:#fff;cursor:pointer}.key-config{display:flex;flex-wrap:wrap;gap:7px;margin-top:10px}.key-config button,.key-config select{padding:7px 9px;border:1px solid #496157;border-radius:6px;background:#21362d;color:#d5e3da;cursor:pointer}.gamepad-map{display:flex;align-items:center;gap:5px;color:#a9bab0;font-size:10px}.player-controls .pause-capture{display:flex;align-items:center;gap:5px;color:#a9bab0;font-size:10px}.player-controls .volume-control{display:flex;align-items:center;gap:6px;color:#a9bab0;font-size:10px}.player-controls input[type=range]{width:92px;accent-color:#88b69a}.player-controls span{margin-left:auto;color:#a9bab0;font-size:10px;font-size:10px}.game-list{margin-top:22px}.game-list h2{color:#41564b;font-size:13px}.game-row{display:flex;align-items:center;gap:10px;padding:12px;border:1px solid #e6ece8;border-radius:8px;background:#fff;margin-top:8px}.game-row div{flex:1;display:grid;gap:5px}.game-row strong{font-size:11px;color:#40544a}.game-row span{font-size:9px;color:#89958f}.game-row button{border:0;border-radius:5px;background:#edf3ef;color:#345b48;padding:8px;font-size:9px;cursor:pointer}
  `] })
export class EmulatorPage implements AfterViewInit, OnDestroy, OnInit {
  @ViewChild('screen') private screen?: ElementRef<HTMLCanvasElement>;
  protected readonly busy = signal(false);
  protected readonly desktop = signal(isTauri());
  protected readonly error = signal('');
  protected readonly paused = signal(false);
  protected readonly pauseOnCapture = signal(readBooleanPreference('kotobaboy.pause-on-ocr-capture.v1', false));
  protected readonly immersionMode = signal(readBooleanPreference('kotobaboy.immersion-mode.v1', false));
  protected readonly keyBindings = signal(readGameKeyBindings());
  protected readonly keyActions: GameKeyAction[] = ['up', 'down', 'left', 'right', 'a', 'b', 'start', 'select', 'l', 'r'];
  protected readonly gamepadBindings = signal(readGamepadButtonBindings());
  protected readonly gamepadButtonIndices = Array.from({ length: 16 }, (_, index) => index);
  protected readonly pendingKeyAction = signal<GameKeyAction | null>(null);
  protected readonly audioMuted = signal(false);
  protected readonly audioVolume = signal(0.8);
  protected readonly fullscreen = signal(false);
  protected readonly rom = signal<{ platform: string; sha256: string; sizeBytes: number } | null>(null);
  protected readonly games = signal<GameSummary[]>([]);
  protected readonly ocrReady = signal(false);
  protected readonly ocrBusy = signal(false);
  protected readonly ocrPreprocessing = signal<OcrPreprocessing>(this.readOcrPreprocessing());
  protected readonly crop = signal<{ left: number; top: number; width: number; height: number } | null>(null);
  protected readonly ocrText = signal<string | null>(null);
  private readonly ocrRawText = signal('');
  private readonly ocrCapture = signal<OcrCaptureMetadata | null>(null);
  private readonly sourceCapturePng = signal<Blob | null>(null);
  protected readonly dialogSaving = signal(false);
  protected readonly ocrRevision = signal('');
  protected readonly tokens = signal<JapaneseTokenSummary[]>([]);
  protected readonly dictionaryResults = signal<Array<{forms:string[];glosses:Array<{language:string;definitions:string[]}>}>>([]);
  protected readonly dictionaryRelease = signal<string | null>(null);
  protected readonly kanjiInfo = signal<{literal:string;misc?:{jlptLevel?:number};readingMeaning?:{groups:Array<{readings:Array<{value:string}>;meanings:Array<{lang?:string;value:string}>}>}}|null>(null);
  protected readonly translationModels = signal<string[]>([]);
  protected readonly selectedTranslationModel = signal('');
  protected readonly translationOptIn = signal(false);
  protected readonly translationContextOptIn = signal(false);
  protected readonly translationBusy = signal(false);
  protected readonly translation = signal<{text:string;model:string;provider:string;providerVersion:string;context:string;uncertain:boolean}|null>(null);
  private activeTranslationRequestId: string | null = null;
  private readonly currentDialogId = signal<number | null>(null);
  private dialogSaveInFlight: Promise<number> | null = null;
  protected readonly savedVocabulary = signal<Record<string, boolean>>({});
  private cropOrigin: { x: number; y: number } | null = null;
  private animationFrame = 0;
  private destroyed = false;
  private sramFlushTimer?: ReturnType<typeof setInterval>;
  private readonly heldKeys = new Set<string>();
  private lastSentKeys = -1;
  private keysSending = false;
  private keysDirty = false;
  private windowFocused = true;
  private audioContext: AudioContext | null = null;
  private audioGain: GainNode | null = null;
  private readonly activeAudioSources = new Set<AudioBufferSourceNode>();
  private audioNextTime = 0;
  private audioPumpBusy = false;

  ngOnInit(): void {
    void this.refreshLibrary();
    if (isTauri()) void invoke<boolean>('ocr_status').then(value => this.ocrReady.set(value)).catch(() => this.ocrReady.set(false));
    if (isTauri()) void invoke<string | null>('language_data_release').then(value => this.dictionaryRelease.set(value)).catch(() => this.dictionaryRelease.set(null));
    if (isTauri()) this.sramFlushTimer = setInterval(() => { void invoke('flush_sram').catch(error => this.error.set(String(error))); }, 5000);
  }
  protected beginCrop(event: PointerEvent): void { const point = this.cropPoint(event); if (!point) return; this.cropOrigin = point; this.crop.set({ left: point.x, top: point.y, width: 0, height: 0 }); (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId); }
  protected moveCrop(event: PointerEvent): void { const point = this.cropPoint(event); if (point) this.updateCrop(point); }
  protected endCrop(event: PointerEvent): void { const point = this.cropPoint(event); if (point) this.updateCrop(point); this.cropOrigin = null; if ((this.crop()?.width ?? 0) < 1 || (this.crop()?.height ?? 0) < 1) this.crop.set(null); }
  protected cancelCrop(): void { this.cropOrigin = null; }
  private cropPoint(event: PointerEvent): { x: number; y: number } | null { const rect = (event.currentTarget as HTMLElement).getBoundingClientRect(); return rect.width && rect.height ? { x: Math.max(0, Math.min(100, (event.clientX - rect.left) / rect.width * 100)), y: Math.max(0, Math.min(100, (event.clientY - rect.top) / rect.height * 100)) } : null; }
  private updateCrop(point: { x: number; y: number }): void { if (!this.cropOrigin) return; const left = Math.min(this.cropOrigin.x, point.x), top = Math.min(this.cropOrigin.y, point.y); this.crop.set({ left, top, width: Math.abs(point.x - this.cropOrigin.x), height: Math.abs(point.y - this.cropOrigin.y) }); }
  protected setOcrText(event: Event): void {
    const text = (event.target as HTMLTextAreaElement).value;
    if (text === this.ocrText()) return;
    this.cancelTranslation();
    this.translationOptIn.set(false);
    this.translationContextOptIn.set(false);
    this.ocrText.set(text);
    this.translation.set(null);
    this.tokens.set([]);
    this.dictionaryResults.set([]);
    this.kanjiInfo.set(null);
  }
  protected async lookupKanji(surface: string): Promise<void> { const literal = [...surface].find(char => /\p{Script=Han}/u.test(char)); if (!literal) return; try { this.kanjiInfo.set(await invoke('lookup_kanji', { literal })); } catch (error) { this.error.set(error instanceof Error ? error.message : String(error)); } }
  protected async lookupDictionary(term: string): Promise<void> { try { this.dictionaryResults.set(await invoke<Array<{forms:string[];glosses:Array<{language:string;definitions:string[]}>}>>('lookup_japanese_word', { term })); } catch (error) { this.error.set(error instanceof Error ? error.message : String(error)); } }
  protected async analyzeJapanese(): Promise<void> {
    const text = this.ocrText();
    if (text === null) return;
    try {
      const result = await invoke<JapaneseTokenSummary[]>('analyze_japanese', { text });
      if (this.ocrText() === text) this.tokens.set(result);
    } catch (error) { this.error.set(error instanceof Error ? error.message : String(error)); }
  }
  protected setTranslationOptIn(event: Event): void { const enabled = (event.target as HTMLInputElement).checked; this.translationOptIn.set(enabled); if (!enabled) { this.translationContextOptIn.set(false); this.cancelTranslation(); } }
  protected setTranslationContextOptIn(event: Event): void { this.translationContextOptIn.set((event.target as HTMLInputElement).checked); }
  protected selectTranslationModel(event: Event): void { this.selectedTranslationModel.set((event.target as HTMLSelectElement).value); }
  protected async loadTranslationModels(): Promise<void> { try { const models = await invoke<string[]>('local_ollama_models'); this.translationModels.set(models); this.selectedTranslationModel.set(models[0] ?? ''); } catch (error) { this.error.set(error instanceof Error ? error.message : String(error)); } }
  protected async translateLocally(): Promise<void> {
    const text = this.ocrText();
    if (!this.translationOptIn() || !this.selectedTranslationModel() || !text || this.translationBusy()) return;
    const requestId = crypto.randomUUID();
    this.activeTranslationRequestId = requestId;
    this.translationBusy.set(true);
    try {
      const result = await invoke<{text:string;model:string;provider:string;providerVersion:string;context:string;uncertain:boolean}>('translate_locally', { text, model: this.selectedTranslationModel(), requestId, includeContext: this.translationContextOptIn() });
      if (this.ocrText() === text) this.translation.set(result);
    } catch (error) { if (this.activeTranslationRequestId === requestId && this.ocrText() === text) this.error.set(error instanceof Error ? error.message : String(error)); }
    finally { if (this.activeTranslationRequestId === requestId) { this.activeTranslationRequestId = null; this.translationBusy.set(false); } }
  }
  protected cancelTranslation(): void { const requestId = this.activeTranslationRequestId; if (requestId) void invoke<boolean>('cancel_translation', { requestId }).catch(() => undefined); }
  protected async saveDialog(): Promise<void> { if (this.ocrText() === null) return; try { await this.persistCurrentDialog(); } catch (error) { this.error.set(error instanceof Error ? error.message : String(error)); } }
  private async persistCurrentDialog(): Promise<number> {
    if (this.dialogSaveInFlight) return this.dialogSaveInFlight;
    const operation = this.persistCurrentDialogOnce();
    this.dialogSaveInFlight = operation;
    this.dialogSaving.set(true);
    try { return await operation; }
    finally {
      if (this.dialogSaveInFlight === operation) this.dialogSaveInFlight = null;
      this.dialogSaving.set(false);
    }
  }
  private async persistCurrentDialogOnce(): Promise<number> {
    let id = this.currentDialogId();
    if (id === null) {
      const capture = this.ocrCapture();
      const sourceImage = this.sourceCapturePng();
      if (capture && sourceImage) {
        const cropSha256 = await invoke<string>('store_capture_png', new Uint8Array(await sourceImage.arrayBuffer()), { headers: { 'content-type': 'image/png' } });
        this.ocrCapture.set({ ...capture, cropSha256 });
      }
      id = await invoke<number>('save_dialog', { rawText: this.ocrRawText(), correctedText: this.ocrText(), ocrModel: this.ocrRevision(), capture: this.ocrCapture() });
      this.currentDialogId.set(id);
      this.sourceCapturePng.set(null);
    } else {
      await invoke('correct_dialog', { id, correctedText: this.ocrText() });
    }
    if (this.translation()) await invoke('save_translation', { dialogId: id, translation: this.translation() });
    return id;
  }
  protected async saveVocabularyToken(token: JapaneseTokenSummary): Promise<void> {
    const game = this.rom();
    if (!game || this.ocrText() === null || this.dialogSaving()) return;
    try {
      const sourceDialogId = await this.persistCurrentDialog();
      await invoke('save_vocabulary', { gameSha256: game.sha256, surface: token.surface, lemma: token.lemma || null, reading: token.reading || null, sourcePhrase: this.ocrText(), sourceDialogId });
      this.savedVocabulary.update(items => ({ ...items, [token.surface]: true }));
      this.error.set('');
    } catch (error) { this.error.set(error instanceof Error ? error.message : String(error)); }
  }
  protected async cancelOcr(): Promise<void> { try { await invoke('cancel_ocr'); } catch (error) { this.error.set(error instanceof Error ? error.message : String(error)); } }

  private readOcrPreprocessing(): OcrPreprocessing {
    try {
      const stored = localStorage.getItem('kotobaboy.ocr-preprocessing.v1');
      return stored === 'nearest-2x' || stored === 'nearest-4x' || stored === 'nearest-6x' || stored === 'gray-contrast-4x' || stored === 'threshold-4x' ? stored : 'original';
    } catch { return 'original'; }
  }

  protected setOcrPreprocessing(event: Event): void {
    const mode = (event.target as HTMLSelectElement).value as OcrPreprocessing;
    this.ocrPreprocessing.set(mode);
    try { localStorage.setItem('kotobaboy.ocr-preprocessing.v1', mode); }
    catch (error) { this.error.set(`Nao foi possivel salvar a preferencia: ${String(error)}`); }
  }

  protected setPauseOnCapture(event: Event): void {
    const enabled = (event.target as HTMLInputElement).checked;
    this.pauseOnCapture.set(enabled);
    try { localStorage.setItem('kotobaboy.pause-on-ocr-capture.v1', String(enabled)); }
    catch (error) { this.error.set(`Nao foi possivel salvar a preferencia: ${String(error)}`); }
  }

  protected setImmersionMode(event: Event): void {
    const enabled = (event.target as HTMLInputElement).checked;
    this.immersionMode.set(enabled);
    try { localStorage.setItem('kotobaboy.immersion-mode.v1', String(enabled)); }
    catch (error) { this.error.set(`Nao foi possivel salvar a preferencia: ${String(error)}`); }
  }

  protected async recognizeCrop(): Promise<void> {
    const canvas = this.screen?.nativeElement, selection = this.crop();
    if (!canvas || !selection || !this.ocrReady() || this.ocrBusy() || this.dialogSaving()) return;
    const sx = Math.round(selection.left / 100 * canvas.width), sy = Math.round(selection.top / 100 * canvas.height);
    const sw = Math.max(1, Math.round(selection.width / 100 * canvas.width));
    const sh = Math.max(1, Math.round(selection.height / 100 * canvas.height));
    let resumeAfterCapture = false;
    this.ocrBusy.set(true);
    this.error.set('');
    try {
      if (this.pauseOnCapture() && !this.paused()) {
        await invoke('pause_emulator');
        this.paused.set(true);
        resumeAfterCapture = true;
        this.stopAudioPlayback();
        await invoke<ArrayBuffer>('read_audio_samples');
      }
      const original = createOcrCanvas(canvas, sx, sy, sw, sh, 'original');
      const originalBlob = await new Promise<Blob>((resolve, reject) => original.toBlob(value => value ? resolve(value) : reject(new Error('Failed to encode source PNG capture')), 'image/png'));
      const cropped = createOcrCanvas(canvas, sx, sy, sw, sh, this.ocrPreprocessing());
      const blob = await new Promise<Blob>((resolve, reject) => cropped.toBlob(value => value ? resolve(value) : reject(new Error('Failed to encode PNG capture')), 'image/png'));
      const result = await invoke<{ text: string; modelRevision: string; elapsedMs: number }>('recognize_crop', new Uint8Array(await blob.arrayBuffer()), { headers: { 'content-type': 'image/png' } });
      this.ocrText.set(result.text);
      this.ocrRawText.set(result.text);
      this.ocrRevision.set(result.modelRevision);
      this.sourceCapturePng.set(originalBlob);
      this.ocrCapture.set({ cropSha256: '', roiX: sx, roiY: sy, roiWidth: sw, roiHeight: sh, frameWidth: canvas.width, frameHeight: canvas.height, preprocessing: this.ocrPreprocessing(), ocrElapsedMs: result.elapsedMs });
      this.currentDialogId.set(null);
      this.savedVocabulary.set({});
    } catch (error) { this.error.set(error instanceof Error ? error.message : String(error)); }
    finally {
      if (resumeAfterCapture && this.paused()) {
        try {
          await invoke('resume_emulator');
          this.paused.set(false);
          await this.audioContext?.resume();
        } catch (error) { this.error.set(error instanceof Error ? error.message : String(error)); }
      }
      this.ocrBusy.set(false);
    }
  }

  private async refreshLibrary(): Promise<void> {
    if (!isTauri()) return;
    try { this.games.set(await invoke<GameSummary[]>('library_games')); }
    catch (error) { this.error.set(error instanceof Error ? error.message : String(error)); }
  }

  protected async launchGame(sha256: string): Promise<void> {
    this.busy.set(true); this.error.set('');
    try {
      if (this.rom()) await invoke('flush_sram');
      const previousSha = this.rom()?.sha256;
      this.rom.set(await invoke<{ platform: string; sha256: string; sizeBytes: number }>('launch_catalog_game', { sha256 }));
      if (previousSha !== sha256) this.clearCaptureReview();
      this.paused.set(false);
    } catch (error) { this.error.set(error instanceof Error ? error.message : String(error)); }
    finally { this.busy.set(false); }
  }

  private clearCaptureReview(): void {
    this.currentDialogId.set(null);
    this.ocrText.set(null);
    this.ocrRawText.set('');
    this.ocrRevision.set('');
    this.ocrCapture.set(null);
    this.sourceCapturePng.set(null);
    this.tokens.set([]);
    this.translation.set(null);
    this.savedVocabulary.set({});
  }

  protected async removeGame(sha256: string): Promise<void> {
    try { await invoke('remove_library_game', { sha256 }); await this.refreshLibrary(); }
    catch (error) { this.error.set(error instanceof Error ? error.message : String(error)); }
  }

  ngAfterViewInit(): void {
    const pump = async () => {
      if (this.rom() && this.screen && isTauri()) {
        void this.sendKeys();
        void this.pumpAudio();
        try {
          const buffer = await invoke<ArrayBuffer>('read_latest_frame');
          if (buffer.byteLength >= 28) {
            const view = new DataView(buffer);
            const width = view.getUint32(16, true);
            const height = view.getUint32(20, true);
            const stride = view.getUint32(24, true);
            if (width > 0 && height > 0 && stride === width * 4 && buffer.byteLength === 28 + stride * height) {
              const canvas = this.screen.nativeElement;
              if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
              const pixels = new Uint8ClampedArray(buffer, 28);
              canvas.getContext('2d')?.putImageData(new ImageData(pixels, width, height), 0, 0);
            }
          }
        } catch (error) {
          this.error.set(error instanceof Error ? error.message : String(error));
        }
      }
      if (!this.destroyed) this.animationFrame = requestAnimationFrame(pump);
    };
    this.animationFrame = requestAnimationFrame(pump);
  }

  ngOnDestroy(): void { this.destroyed = true; this.cancelTranslation(); cancelAnimationFrame(this.animationFrame); if (this.sramFlushTimer) clearInterval(this.sramFlushTimer); this.stopAudioPlayback(); void this.audioContext?.close(); void invoke('flush_sram').catch(() => undefined); void invoke('set_emulator_keys', { keys: 0 }).catch(() => undefined); }

  @HostListener('window:keydown', ['$event'])
  protected onKeyDown(event: KeyboardEvent): void {
    if (this.pendingKeyAction()) {
      event.preventDefault();
      event.stopPropagation();
      if (event.code === 'Escape') this.pendingKeyAction.set(null);
      else if (!event.repeat) this.finishKeyRebind(event.code);
      return;
    }
    void this.activateAudio();
    const bit = this.keyBit(event.code);
    if (bit === undefined || !this.rom()) return;
    event.preventDefault();
    if (this.heldKeys.has(event.code)) return;
    this.heldKeys.add(event.code);
    void this.sendKeys();
  }

  @HostListener('window:keyup', ['$event'])
  protected onKeyUp(event: KeyboardEvent): void {
    if (!this.heldKeys.delete(event.code)) return;
    event.preventDefault();
    void this.sendKeys();
  }

  @HostListener('window:blur')
  protected onWindowBlur(): void { this.windowFocused = false; this.heldKeys.clear(); void this.sendKeys(); }

  @HostListener('window:focus')
  protected onWindowFocus(): void { this.windowFocused = true; void this.sendKeys(); }

  @HostListener('document:fullscreenchange')
  protected onFullscreenChange(): void {
    const canvas = this.screen?.nativeElement;
    const active = document.fullscreenElement === canvas?.parentElement;
    this.fullscreen.set(active);
    if (canvas) {
      if (active) {
        const integerScale = Math.max(1, Math.floor(Math.min(innerWidth / canvas.width, innerHeight / canvas.height)));
        canvas.style.width = `${canvas.width * integerScale}px`;
        canvas.style.height = `${canvas.height * integerScale}px`;
      } else {
        canvas.style.removeProperty('width');
        canvas.style.removeProperty('height');
      }
    }
  }

  @HostListener('window:pointerdown')
  protected onPointerAudioGesture(): void { void this.activateAudio(); }

  private async activateAudio(): Promise<void> {
    if (!this.rom() || !isTauri()) return;
    try {
      this.audioContext ??= new AudioContext();
      if (!this.audioGain) {
        this.audioGain = this.audioContext.createGain();
        this.audioGain.connect(this.audioContext.destination);
        this.applyAudioGain();
      }
      if (this.audioContext.state === 'suspended') await this.audioContext.resume();
    } catch (error) { this.error.set(`Audio indisponivel: ${String(error)}`); }
  }

  private async pumpAudio(): Promise<void> {
    const context = this.audioContext;
    if (!context || context.state !== 'running' || !this.rom() || this.paused() || this.audioPumpBusy) return;
    this.audioPumpBusy = true;
    try {
      const data = await invoke<ArrayBuffer>('read_audio_samples');
      const packet = parsePcmPacket(data);
      if (!packet) throw new Error('Pacote PCM invalido');
      const { frameCount: frames, sampleRate, dataOffset } = packet;
      if (!frames) return;
      const buffer = context.createBuffer(2, frames, sampleRate);
      const left = buffer.getChannelData(0), right = buffer.getChannelData(1);
      for (let i = 0; i < frames; i++) { left[i] = packet.view.getInt16(dataOffset + i * 4, true) / 32768; right[i] = packet.view.getInt16(dataOffset + i * 4 + 2, true) / 32768; }
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(this.audioGain ?? context.destination);
      this.audioNextTime = Math.max(this.audioNextTime, context.currentTime + 0.025);
      this.activeAudioSources.add(source);
      source.onended = () => this.activeAudioSources.delete(source);
      source.start(this.audioNextTime);
      this.audioNextTime += buffer.duration;
    } catch (error) { this.error.set(`Falha ao reproduzir audio: ${String(error)}`); }
    finally { this.audioPumpBusy = false; }
  }

  private keyBit(code: string): number | undefined {
    const action = (Object.keys(this.keyBindings()) as GameKeyAction[]).find(key => this.keyBindings()[key] === code);
    if (!action || ((action === 'l' || action === 'r') && this.rom()?.platform.toLowerCase() !== 'gba')) return undefined;
    return GAME_KEY_BITS[action];
  }

  protected beginKeyRebind(action: GameKeyAction): void { this.pendingKeyAction.set(action); }

  protected keyName(code: string): string { return code.replace(/^Key/, '').replace(/^Arrow/, ''); }

  protected keyActionLabel(action: GameKeyAction): string {
    return { right: 'Direita', left: 'Esquerda', up: 'Cima', down: 'Baixo', a: 'A', b: 'B', start: 'Start', select: 'Select', l: 'L', r: 'R' }[action];
  }

  protected resetKeyBindings(): void {
    const bindings = { ...DEFAULT_GAME_KEY_BINDINGS };
    this.keyBindings.set(bindings);
    this.pendingKeyAction.set(null);
    try { localStorage.removeItem('kotobaboy.game-key-bindings.v1'); }
    catch (error) { this.error.set(`Não foi possível redefinir as teclas: ${String(error)}`); }
    void this.sendKeys();
  }

  protected setGamepadBinding(action: GamepadAction, event: Event): void {
    const button = Number((event.target as HTMLSelectElement).value);
    if (!Number.isInteger(button) || button < 0 || button >= 32) return;
    const bindings = rebindGamepadButton(this.gamepadBindings(), action, button);
    this.gamepadBindings.set(bindings);
    try { localStorage.setItem('kotobaboy.gamepad-button-bindings.v1', JSON.stringify(bindings)); }
    catch (error) { this.error.set(`Não foi possível salvar os botões: ${String(error)}`); }
    void this.sendKeys();
  }

  protected resetGamepadBindings(): void {
    const bindings = { ...DEFAULT_GAMEPAD_BUTTON_BINDINGS };
    this.gamepadBindings.set(bindings);
    try { localStorage.removeItem('kotobaboy.gamepad-button-bindings.v1'); }
    catch (error) { this.error.set(`Não foi possível redefinir os botões: ${String(error)}`); }
    void this.sendKeys();
  }

  private finishKeyRebind(code: string): void {
    const action = this.pendingKeyAction();
    if (!action || !code || code.startsWith('Control') || code.startsWith('Alt') || code.startsWith('Shift') || code.startsWith('Meta')) return;
    const bindings = rebindGameKey(this.keyBindings(), action, code);
    this.keyBindings.set(bindings);
    this.pendingKeyAction.set(null);
    try { localStorage.setItem('kotobaboy.game-key-bindings.v1', JSON.stringify(bindings)); }
    catch (error) { this.error.set(`Não foi possível salvar as teclas: ${String(error)}`); }
    void this.sendKeys();
  }

  private async sendKeys(): Promise<void> {
    if (!isTauri() || !this.rom()) return;
    if (this.keysSending) { this.keysDirty = true; return; }
    this.keysSending = true;
    try {
      do {
        this.keysDirty = false;
        let keyboardKeys = 0;
        let gamepadKeys = 0;
        for (const code of this.heldKeys) keyboardKeys |= this.keyBit(code) ?? 0;
        if (this.windowFocused) {
          const gamepad = Array.from(navigator.getGamepads()).find((pad): pad is Gamepad => pad !== null && pad.connected);
          if (gamepad) gamepadKeys = mapGamepadToKeys(gamepad, this.rom()!.platform, this.gamepadBindings());
        }
        const keys = combineInputMasks(keyboardKeys, gamepadKeys, this.windowFocused);
        if (keys !== this.lastSentKeys) {
          await invoke('set_emulator_keys', { keys });
          this.lastSentKeys = keys;
        }
      } while (this.keysDirty);
    }
    catch (error) { this.error.set(error instanceof Error ? error.message : String(error)); }
    finally { this.keysSending = false; if (this.keysDirty) void this.sendKeys(); }
  }

  protected readonly showKeyBindings = signal(false);

  protected toggleKeyConfig(): void { this.showKeyBindings.update(visible => !visible); }

  protected setAudioVolume(event: Event): void {
    this.audioVolume.set(Number((event.target as HTMLInputElement).value));
    this.applyAudioGain();
  }

  protected toggleAudioMute(): void {
    this.audioMuted.update(muted => !muted);
    this.applyAudioGain();
  }

  private applyAudioGain(): void {
    if (this.audioGain && this.audioContext) {
      this.audioGain.gain.setTargetAtTime(this.audioMuted() ? 0 : this.audioVolume(), this.audioContext.currentTime, 0.015);
    }
  }

  private stopAudioPlayback(): void {
    for (const source of this.activeAudioSources) {
      try { source.stop(); } catch { /* Source already stopped. */ }
      source.disconnect();
    }
    this.activeAudioSources.clear();
    this.audioNextTime = this.audioContext?.currentTime ?? 0;
  }

  protected async togglePause(): Promise<void> {
    const command = this.paused() ? 'resume_emulator' : 'pause_emulator';
    try {
      await invoke(command);
      this.paused.update(value => !value);
      if (this.paused()) {
        this.stopAudioPlayback();
        await invoke<ArrayBuffer>('read_audio_samples');
      } else {
        await this.audioContext?.resume();
      }
    }
    catch (error) { this.error.set(error instanceof Error ? error.message : String(error)); }
  }

  protected async toggleFullscreen(): Promise<void> {
    const stage = this.screen?.nativeElement.parentElement;
    if (!stage) return;
    try {
      if (document.fullscreenElement === stage) await document.exitFullscreen();
      else await stage.requestFullscreen();
    } catch (error) { this.error.set(`Fullscreen indisponivel: ${String(error)}`); }
  }

  protected async saveState(): Promise<void> { try { await invoke('save_state'); } catch (error) { this.error.set(error instanceof Error ? error.message : String(error)); } }
  protected async loadState(): Promise<void> { try { await invoke('load_state'); } catch (error) { this.error.set(error instanceof Error ? error.message : String(error)); } }

  protected async resetGame(): Promise<void> {
    try { await invoke('reset_emulator'); }
    catch (error) { this.error.set(error instanceof Error ? error.message : String(error)); }
  }

  protected async pickRom(): Promise<void> {
    if (!isTauri()) return;
    this.error.set('');
    try {
      this.busy.set(true);
      if (this.rom()) { await invoke('flush_sram'); this.stopAudioPlayback(); }
      const identity = await invoke<{ platform: string; sha256: string; sizeBytes: number } | null>('select_and_load_rom');
        if (!identity) return;
      await invoke<ArrayBuffer>('read_audio_samples');
      this.audioNextTime = this.audioContext?.currentTime ?? 0;
      this.rom.set(identity);
      this.paused.set(false);
      this.clearCaptureReview();
      await this.refreshLibrary();
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.busy.set(false);
    }
  }
}

@Component({ selector: 'app-analysis-page', template: `
  <section class="simple-page"><span class="section-kicker">ESTUDO DE CENA</span><h1>Historico de dialogos</h1><p>Consulte capturas corrigidas e traducoes locais salvas por jogo.</p>
  @if (games().length) { <label>Jogo <select [value]="selectedGame()" (change)="selectGame($event)">@for (game of games(); track game.sha256) { <option [value]="game.sha256">{{ game.fileName }} ({{ game.platform.toUpperCase() }})</option> }</select></label><button type="button" (click)="refresh()">Atualizar</button> }
  @if (error()) { <div class="notice error"><strong>Falha ao abrir historico</strong><span>{{ error() }}</span></div> }
  @if (!games().length) { <div class="notice"><strong>Nenhum jogo na biblioteca</strong><span>Adicione um jogo e salve um dialogo reconhecido pelo OCR para iniciar o historico.</span></div> }
  @if (games().length && !dialogs().length) { <div class="notice"><strong>Nenhum dialogo salvo para este jogo</strong><span>Use a captura OCR na tela do emulador e salve o texto revisado.</span></div> }
  @for (dialog of dialogs(); track dialog.id) { <article class="history-card"><small>{{ formatDate(dialog.capturedAt) }} | OCR {{ dialog.ocrModel || 'desconhecido' }}</small>@if (dialog.cropSha256) { <small>Recorte {{ dialog.roiX }},{{ dialog.roiY }} {{ dialog.roiWidth }}x{{ dialog.roiHeight }} de {{ dialog.frameWidth }}x{{ dialog.frameHeight }} | {{ dialog.preprocessing }} | {{ dialog.ocrElapsedMs }} ms | SHA-256 {{ dialog.cropSha256 }}</small> }<label>Texto original<textarea readonly [value]="dialog.rawText"></textarea></label><label>Texto revisado<textarea [value]="correctionFor(dialog)" (input)="updateCorrection(dialog.id, $event)"></textarea></label><button type="button" (click)="saveCorrection(dialog)">Salvar correcao</button><button type="button" (click)="removeDialog(dialog.id)">Apagar dialogo</button>@for (translation of dialog.translations; track translation.provider + translation.model) { <div class="translation"><small>{{ translation.provider }} / {{ translation.model }} / {{ translation.providerVersion }}</small><p>{{ translation.translatedText }}</p>@if (translation.context) { <small>Contexto usado: {{ translation.context }}</small> }</div> }</article> }
  </section>`, styles: [`:host{display:block}.simple-page{max-width:900px;margin:48px auto;padding-bottom:80px}.section-kicker{color:#89968f;font-size:9px;font-weight:750;letter-spacing:1.1px}h1{margin:12px 0 8px;color:#1b2d26;font-size:28px;font-weight:650}p{color:#89958f;font-size:12px}.notice,.history-card{display:grid;gap:10px;margin-top:16px;padding:17px;border:1px solid #e8edeb;border-radius:10px;background:#fff}.notice strong{color:#40544a;font-size:12px}.notice span,.history-card small{color:#87938d;font-size:10px}.history-card label{display:grid;gap:5px;color:#53675c;font-size:10px}.history-card textarea{min-height:64px;padding:9px;border:1px solid #e1e8e4;border-radius:6px;font:12px inherit;resize:vertical}.history-card button,button{width:max-content;padding:8px 11px;border:0;border-radius:6px;background:#174b3d;color:white;cursor:pointer}.translation{border-top:1px solid #edf0ee;padding-top:8px}.translation p{margin:5px 0;color:#43584b;white-space:pre-wrap}`] })
export class AnalysisPage implements OnInit {
  protected readonly games = signal<GameSummary[]>([]);
  protected readonly selectedGame = signal('');
  protected readonly dialogs = signal<Array<{id:number;gameSha256:string;rawText:string;correctedText:string|null;ocrModel:string|null;cropSha256:string|null;roiX:number|null;roiY:number|null;roiWidth:number|null;roiHeight:number|null;frameWidth:number|null;frameHeight:number|null;preprocessing:string|null;ocrElapsedMs:number|null;capturedAt:number;translations:Array<{provider:string;model:string;providerVersion:string;context:string;translatedText:string;createdAt:number}>}>>([]);
  protected readonly error = signal('');
  private readonly edits = signal<Record<number,string>>({});
  ngOnInit(): void { if (isTauri()) void invoke<GameSummary[]>('library_games').then(games => { this.games.set(games); if (games.length) { this.selectedGame.set(games[0].sha256); void this.refresh(); } }).catch(error => this.error.set(String(error))); }
  protected selectGame(event: Event): void { this.selectedGame.set((event.target as HTMLSelectElement).value); void this.refresh(); }
  protected async refresh(): Promise<void> { const sha=this.selectedGame(); if(!sha)return; try { this.dialogs.set(await invoke('list_dialogs',{gameSha256:sha})); this.edits.set({}); this.error.set(''); } catch(error) { this.error.set(String(error)); } }
  protected correctionFor(dialog:{id:number;rawText:string;correctedText:string|null}): string { return this.edits()[dialog.id] ?? dialog.correctedText ?? dialog.rawText; }
  protected updateCorrection(id:number,event:Event): void { this.edits.update(current=>({...current,[id]:(event.target as HTMLTextAreaElement).value})); }
  protected async saveCorrection(dialog:{id:number;rawText:string;correctedText:string|null}): Promise<void> { try { await invoke('correct_dialog',{id:dialog.id,correctedText:this.correctionFor(dialog)}); await this.refresh(); } catch(error) { this.error.set(String(error)); } }
  protected async removeDialog(id:number): Promise<void> { if (!window.confirm('Apagar este dialogo, traducao e recorte local?')) return; try { await invoke('remove_dialog',{id}); await this.refresh(); } catch(error) { this.error.set(String(error)); } }
  protected formatDate(timestamp:number): string { return new Date(timestamp*1000).toLocaleString(); }
}

@Component({ selector: 'app-vocabulary-page', template: `
  <section class="simple-page"><span class="section-kicker">PALAVRAS SALVAS</span><h1>Vocabul?rio</h1><p>Palavras guardadas durante suas sess?es, com a frase de origem.</p>
  @if (error()) { <div class="notice error"><strong>Falha ao carregar vocabul?rio</strong><span>{{ error() }}</span></div> }
  @if (!error() && !items().length) { <div class="notice"><strong>Seu caderno est? vazio</strong><span>Salve uma palavra durante a an?lise de di?logo para encontr?-la aqui.</span></div> }
  @for (item of items(); track item.id) { <article class="vocabulary-card"><div><strong>{{ item.surface }}</strong>@if (item.reading) { <span>{{ item.reading }}</span> }@if (item.lemma && item.lemma !== item.surface) { <small>Lema: {{ item.lemma }}</small> }</div><blockquote>{{ item.sourcePhrase || 'Frase de origem indispon?vel' }}</blockquote><small>{{ item.gameSha256 ? 'Jogo ' + item.gameSha256.slice(0, 12) : 'Jogo removido' }} ? {{ formatDate(item.createdAt) }}</small><button type="button" (click)="remove(item.id)">Remover</button></article> }
  </section>`, styles: [`:host{display:block}.simple-page{max-width:900px;margin:48px auto;padding-bottom:80px}.section-kicker{color:#89968f;font-size:9px;font-weight:750;letter-spacing:1.1px}h1{margin:12px 0 8px;color:#1b2d26;font-size:28px;font-weight:650}p{color:#89958f;font-size:12px}.notice,.vocabulary-card{display:grid;gap:10px;margin-top:16px;padding:17px;border:1px solid #e8edeb;border-radius:10px;background:#fff}.notice strong,.vocabulary-card strong{color:#40544a;font-size:13px}.notice span,.vocabulary-card small,.vocabulary-card>div>span{color:#87938d;font-size:10px}.vocabulary-card>div{display:flex;align-items:baseline;gap:10px}.vocabulary-card blockquote{margin:0;padding-left:12px;border-left:2px solid #b8d0c3;color:#52665a;font-size:12px;white-space:pre-wrap}.vocabulary-card button,button{width:max-content;padding:8px 11px;border:0;border-radius:6px;background:#174b3d;color:white;cursor:pointer}`] })
export class VocabularyPage implements OnInit {
  protected readonly items = signal<Array<{id:number;gameSha256:string|null;surface:string;lemma:string|null;reading:string|null;sourcePhrase:string|null;createdAt:number}>>([]);
  protected readonly error = signal('');
  ngOnInit(): void { if (isTauri()) void this.refresh(); }
  protected async refresh(): Promise<void> { try { this.items.set(await invoke('list_vocabulary')); this.error.set(''); } catch(error) { this.error.set(String(error)); } }
  protected async remove(id:number): Promise<void> { try { await invoke('remove_vocabulary',{id}); await this.refresh(); } catch(error) { this.error.set(String(error)); } }
  protected formatDate(timestamp:number): string { return new Date(timestamp*1000).toLocaleDateString(); }
}

@Component({ selector: 'app-settings-page', template: `<section class="simple-page"><span class="section-kicker">PREFERÊNCIAS</span><h1>Configurações</h1><p>Privacidade e serviços locais.</p><div class="notice"><strong>Processamento local por padrão</strong><span>Telemetria desativada. OCR, análise linguística e tradução opcional só serão disponibilizados após instalação e configuração dos componentes correspondentes.</span></div></section>`, styles: [`:host{display:block}.simple-page{max-width:900px;margin:48px auto;padding-bottom:80px}.section-kicker{color:#89968f;font-size:9px;font-weight:750;letter-spacing:1.1px}h1{margin:12px 0 8px;color:#1b2d26;font-size:28px;font-weight:650;letter-spacing:-.8px}p{color:#89958f;font-size:12px}.notice{display:grid;gap:7px;margin-top:24px;padding:17px;border:1px solid #e8edeb;border-radius:10px;background:#fff}.notice strong{color:#40544a;font-size:12px}.notice span{color:#87938d;font-size:10px;line-height:1.6}`] })
export class SettingsPage {}
