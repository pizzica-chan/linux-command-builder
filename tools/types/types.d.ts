/* ファイルどうしで受け渡すものの形。tsc で、名前の打ち間違いや渡すものの抜けを見つけるのに使う。画面では使わない */

interface Span { start: number; end: number }

// ---------- shell-parse.js の木 ----------

type ShellPart =
  | (Span & { type: 'text' | 'escape'; value: string })
  | (Span & { type: 'single'; value: string; ansi?: boolean })
  | (Span & { type: 'double'; parts: ShellPart[] })
  | (Span & { type: 'param'; name: string; prefix: string; index: string; rest: string; braces: boolean; inner?: ShellPart[]; z?: { flags: string; marks: string; nested: any } | null })
  | (Span & { type: 'command'; body: ShellScript | null; tick?: boolean })
  | (Span & { type: 'procsub'; dir: '<' | '>' | '='; body: ShellScript | null })
  | (Span & { type: 'arith'; text: string; inner?: ShellPart[] })
  | (Span & { type: 'array'; words: ShellWord[] });

interface ShellWord extends Span {
  type: 'word';
  parts: ShellPart[];
  value: string;
  text: string;
  dynamic: boolean;
  quoted: boolean;
  glob?: boolean;
  brace?: boolean;
  /** 波括弧を広げたもののとき、もとの語 */
  from?: ShellWord;
  /** 変数を値に置き換えたもの。start と end は、もとの変数の場所 */
  swapped?: boolean;
  /** 波括弧を広げた、いくつかをまとめたもの */
  run?: { n: number; first: ShellWord[]; last: ShellWord | null };
  tilde?: boolean;
  symbol?: boolean;
  /** zsh の *(.) の ( ) の中 */
  /** [::1] のような IPv6 のアドレスで、[ ] をファイル名の型と読まないもの */
  v6?: boolean;
  quals?: string;
  /** zsh の =ls の、コマンドの名前 */
  equals?: string;
  assign?: { name: string; append: boolean; valueStart: number };
}
interface ShellRedir extends Span {
  type: 'redir';
  op: string;
  fd: number | null;
  fdVar: string | null;
  target: ShellWord | null;
  /** 出力先が決まらずに、エラーになるもの。2 つ以上に広がるときはその数、2>& a.txt のように番号を書く所に名前があるときは 1 */
  broken?: number;
  /** sh で動かすので、> の後ろの * がファイルの名前に広がらない */
  literal?: boolean;
  body?: Span & { text: string; inner?: ShellPart[] };
  bodyEnd?: number;
}
interface ShellScript extends Span {
  type: 'script';
  items: { node: ShellPipeline; op: (Span & { text: string; free?: boolean }) | null; line?: boolean }[];
}
interface ShellPipeline extends Span {
  type: 'pipeline';
  negated: boolean;
  timed: boolean;
  coproc?: string;
  cmds: ShellCommand[];
  pipes: (Span & { text: string })[];
  marks: (Span & { text: string })[];
  background?: boolean;
}
interface InPipe { pipeline?: ShellPipeline; pipeIndex?: number; redirs?: ShellRedir[]; detached?: boolean }
/** far は、sudo や command のあとなど、シェルの関数の動かない所 */
type ShellSimple = Span & InPipe & { type: 'simple'; far?: boolean; assigns: ShellWord[]; words: ShellWord[]; redirs: ShellRedir[] };
type ShellCommand =
  | ShellSimple
  | (Span & InPipe & { type: 'subshell'; body: ShellScript })
  | (Span & InPipe & { type: 'group'; body: ShellScript; always?: ShellScript; anon?: boolean; args?: ShellWord[] })
  | (Span & InPipe & { type: 'if'; clauses: { cond: ShellScript; body: ShellScript }[]; otherwise: ShellScript | null })
  | (Span & InPipe & { type: 'loop'; kind: 'while' | 'until'; cond: ShellScript; body: ShellScript })
  | (Span & InPipe & { type: 'for'; select: boolean; name: ShellWord | null; names?: ShellWord[]; words: ShellWord[] | null; body: ShellScript })
  | (Span & InPipe & { type: 'cfor'; expr: string; repeat?: ShellWord; inner?: ShellPart[]; body: ShellScript })
  | (Span & InPipe & { type: 'case'; word: ShellWord | null; items: (Span & { patterns: ShellWord[]; body: ShellScript; end_: string; mark?: string })[] })
  | (Span & InPipe & { type: 'func'; keyword?: boolean; name: ShellWord | null; names?: ShellWord[]; body: ShellCommand | null })
  | (Span & InPipe & { type: 'cond'; words: ShellWord[] })
  | (Span & InPipe & { type: 'arithcmd'; text: string; inner?: ShellPart[] });

/** zsh は zsh として読んだか、zshOnly は bash では使えない書き方があったか */
interface ShellParsed { ast: ShellScript; errors: ShellError[]; comments: (Span & { text: string })[]; keywords: Span[]; zsh: boolean; zshOnly: boolean }
interface CompleteOptions {
  area: HTMLElement;
  input(): any;
  host: HTMLElement;
  button: HTMLElement;
  id?: string;
  find(src: string, at: number): any;
  place?(box: HTMLElement, list: HTMLElement, at: number): void;
  script?: boolean;
}
interface ExplainOptions { cron?: boolean; script?: boolean; funcs?: [string, number | null][]; aliases?: Map<string, string>; zsh?: boolean; feeds?: number }
interface ShellError extends Span { message: string; incomplete?: boolean }

// ---------- 辞書（commands/base.js） ----------

interface OptSpec { key: string; names: string[]; text: string; arg: ArgSpec | null; common?: boolean; [more: string]: any }
interface ArgSpec { name: string; kind: string; choices?: { value: string; desc: string }[]; optional?: boolean; [more: string]: any }
interface CommandSpec {
  name: string;
  aliases: string[];
  cat: string;
  sum: string;
  parent?: CommandSpec | null;
  subMap?: Map<string, CommandSpec>;
  optMap: Map<string, OptSpec>;
  opts: OptSpec[];
  [more: string]: any;
}

// ---------- command-info.js が作るもの ----------

interface InfoItem extends Span { type: string; key?: string; name?: string; opt?: OptSpec; value?: string | null; valueText?: string; valueSpan?: Span | null; valueWord?: ShellWord | null; word?: ShellWord; reason?: string; role?: any; [more: string]: any }
interface CommandInfo {
  /** 波括弧を広げずに、書いたままの形で読んだもの */
  raw?: CommandInfo;
  /** 1 行目に書いたシェルにはない、zsh だけのコマンドか */
  foreign?: boolean;
  /** 辞書の say が要約の文を作ったか */
  said?: boolean;
  name: string;
  nameWord: ShellWord | null;
  func: boolean;
  /** 登録したエイリアス。source は、続きの引数も入れて置き換えたもの。count は、置き換えた語の数。here は、同じ入力の中で付けたものか。many は、中身の候補がいくつかあるか */
  alias?: { name: string; text: string; source: string; count: number; here: boolean; many: boolean; line?: string[] | null; suffix?: string; hash?: boolean };
  spec: CommandSpec | null;
  sub: CommandSpec | null;
  path: CommandSpec[];
  items: InfoItem[];
  opts: InfoItem[];
  operands: { word: ShellWord; role: any; [more: string]: any }[];
  nested: any[];
  [more: string]: any;
}
interface FoundCommand {
  node: ShellSimple;
  info: CommandInfo;
  parent: FoundCommand | null;
  detached: boolean;
  /** `…` の中の \ を外してから読んだので、書き換えられないもの */
  escaped?: boolean;
  /** 実行しても動かないもの。redir は出力先の書き方で、fail は引数の書き方でエラーになる */
  dead?: 'redir' | 'fail' | 'check';
  prev: { node: ShellSimple; info: CommandInfo } | null;
  group: any[];
  /** 変数を値に置き換えた形。値で動きが変わるときだけ */
  runs?: FoundCommand[];
  /** 外側のコマンドの runs に含まれているもの */
  covered?: boolean;
}

// ---------- 説明と判定 ----------

type EffectLevel = 'read' | 'shell' | 'maybe' | 'change';
interface EffectResult { level: EffectLevel; what: string[]; also?: string[] }
type WarningLevel = 'danger' | 'caution' | 'pitfall';
interface Warning { level: WarningLevel; text: string; start?: number; end?: number; detached?: boolean; fix?: string }
/** コマンド置換の範囲。open と close は、始まりと終わりの記号の文字数（閉じていなければ close は 0） */
interface SubRange extends Span { depth: number; open: number; close: number }
interface Step extends Span { text: string; link: string; kids: Step[]; detached: boolean; sub?: number }
interface Row extends Span { src: string; text: string; note: string; kind: string; kids: Row[]; detached: boolean; sub?: number }

interface Explained {
  src: string;
  zsh: boolean;
  zshOnly: boolean;
  asts: ShellScript[];
  cron: any[] | null;
  errors: ShellError[];
  comments: (Span & { text: string })[];
  keywords: Span[];
  steps: Step[];
  rows: Row[];
  commands: FoundCommand[];
  /** 組み立ての欄で使う、波括弧を広げずに読んだもの */
  forms: FoundCommand[];
  warnings: Warning[];
  subs: SubRange[];
  tell: {
    /** inside は、( ) の中などの、別のシェルで動く所のとき */
    steps(p: Partial<ShellPipeline>, inside?: string): Step[];
    node(node: any, env?: { piped?: boolean }): string;
    cond(script: ShellScript): string | null;
    /** $( ) の中のコマンドがすること */
    inside(words: ShellWord[]): Step[];
    insideCond(script: { items: ShellScript['items'] }): Step[];
    value(word: ShellWord): string;
    test(node: any): string | null;
    info(node: ShellCommand): CommandInfo;
    /** 波括弧を広げずに読んだもの */
    raw(node: ShellCommand): CommandInfo;
    redirs(node: ShellCommand): string[];
    param(p: { name: string; prefix: string; index: string; rest: string }): string;
    /** いつも同じ結果になる条件なら、その結果 */
    always(script: ShellScript): boolean | null;
  };
}

// ---------- flow.js の部品 ----------

/** ある位置にあるものの種類。color は、style.css の tok- のあとに付く名前 */
/** 使用例。cmd はコマンド、text はその要約、opts は使っているオプション */
interface CommandUsage { cmd: string; text: string; opts: Set<any>; level: EffectLevel | 'danger' }

interface Kind extends Span { label: string; color: string; text: string; /** 使用例のコマンドと、それに付ける判定と、それが何をするか */ example?: string; level?: EffectLevel | 'danger'; say?: string }

interface ScriptCall extends Span {
  /** case の値と同じ名前の関数を動かすもの */
  pick?: boolean;
  type: 'func' | 'script';
  name?: string;
  path?: string;
  mode?: 'source' | 'run';
  back?: boolean;
  args: string[];
  to?: number;
  /** 呼ぶ側のスクリプトの番号 */
  from?: number;
  within?: string;
}
interface FlowBranch { label?: string; text?: string; other?: boolean; test?: FlowBlock[]; inside?: Step[]; blocks: FlowBlock[]; fall?: string }
interface FlowBlock extends Partial<Span> {
  kind?: 'do' | 'list' | 'chain' | 'if' | 'loop' | 'pipe' | 'group' | 'def' | 'note';
  level: EffectLevel | null;
  what: string[];
  calls: ScriptCall[];
  warnings: Warning[];
  memo?: string[];
  side?: string[];
  back?: boolean;
  steps?: Step[];
  /** for や if の値に書いた $( ) の中のコマンドがすること */
  inside?: Step[];
  /** for で使う値がどこから来るか */
  from?: string[];
  jump?: string;
  /** 手前で抜けるので、動かない所か */
  past?: boolean;
  plain?: string;
  items?: FlowBlock[];
  parts?: any[];
  question?: string;
  text?: string;
  test?: FlowBlock[];
  branches?: FlowBranch[];
  also?: boolean;
  short?: boolean;
  body?: FlowBlock[];
  endless?: boolean;
  sub?: boolean;
  io?: string[];
  names?: string[];
  func?: FlowFunc;
}
interface FlowParam { name: string; into: string[]; uses: string[]; fallback: string; must: boolean; shifts?: boolean }
interface FlowFunc extends Span { wraps: number | null; params?: FlowParam[]; name: string; memo: string[]; calls: ScriptCall[]; blocks: FlowBlock[] }
interface FlowFile {
  name: string;
  text: string;
  now: Explained;
  blocks: FlowBlock[];
  funcs: FlowFunc[];
  calls: ScriptCall[];
  header: string[];
  shell: string;
  lines: number[];
  vars?: { args: string[]; outside: { name: string; start: number; fallback: boolean }[]; set: Set<string> };
  params?: FlowParam[];
  index?: number;
  near?: number[];
}
interface FlowLink { from: number; to: number; missing: string; path: string; mode: 'source' | 'run'; calls: ScriptCall[] }
interface FlowProject { files: FlowFile[]; links: FlowLink[]; level?: (call: Partial<ScriptCall>) => EffectLevel | null }
interface FlowTree { file?: number; missing?: string; link?: FlowLink; again?: boolean; loop?: boolean; kids: FlowTree[] }

// ---------- 画面のファイルどうしの受け渡し ----------

type Child = Node | string | null | undefined | false | Child[];

interface Window {
  ShellParse: {
    parse(src: string, base?: number, zsh?: boolean | null): ShellParsed;
    isZsh(): boolean;
    within<T>(zsh: boolean | null, fn: () => T): T;
    linkOf(r: any): string | null;
    isQuiet(t: string): boolean;
    isDry(info: any): boolean;
    fedBy(redirs: any[], at?: string): any;
    doorOf(t: string): string;
    docOf(node: any): any;
    eachSimple(node: any, fn: (node: ShellSimple) => void): void;
    eachFunction(node: any, fn: (node: any) => void): void;
  };
  CommandDict: {
    COMMANDS: Map<string, CommandSpec>;
    CATEGORIES: [string, string][]; descOf(opt: any): string;
    add(names: string, def: Record<string, any>): any;
    addZsh(names: string, def: Record<string, any>): void;
    ZSH: Map<string, CommandSpec>;
    sumOf(spec: CommandSpec): string;
    parseArgs(text: string): ArgSpec[];
    get(name: string): CommandSpec | null;
    unversioned(name: string): string;
  };
  AwsOptions: Record<string, string>;
  AwsCommon: string;
  CommandOptionNames: Record<string, any>;
  CommandValues: {
    C(text: string): string;
    uncode(text: string): string;
    explainValue(kind: string, value: string, ...more: any[]): any;
    signalName(v: string): { name: string; num: number; desc: string } | null;
    explainSed(code: string): string | null;
    explainAwk(code: string): string | null;
    awkParts(code: string): string[] | null;
    octalMode(v: string): string | null;
    symbolicMode(v: string): string | null;
  };
  ZshText: {
    VARS: Record<string, string>;
    OPTIONS: Record<string, string>;
    param(p: any, plain: (p: any, quoted?: boolean) => string): string;
    quals(text: string): string;
    globNotes(word: ShellWord): string[];
    option(name: string, on?: boolean): string;
    HOOKS: Record<string, string>;
  };
  CommandAnalyze: {
    analyze(node: ShellSimple, funcs?: Map<string, number | null>): CommandInfo;
    wrapAt(func: any): number | null;
    commandName(word: ShellWord): string;
    specPath(spec: CommandSpec): string;
    namesOf(spec: CommandSpec): string | undefined;
    lookupName(spec: CommandSpec, name: string): { known: boolean; arg: boolean; optional?: boolean } | null;
  };
  CronText: { parseLine(line: string): any; nextRuns(fields: any, from: Date, count: number): Date[] };
  CommandDanger: { check(input: any): Warning[]; findWide(src: string): (Span & { ch: string })[]; fixWide(src: string): string; SHELLS: Set<string> };
  RiskRules: {
    doubt(r: EffectResult | null, warnings: { level: string }[]): EffectResult | null;
    [name: string]: any;
  };
  CommandEffect: {
    of(cmd: FoundCommand): EffectResult | null;
    ofCommand(cmd: FoundCommand): EffectResult | null;
    redirs(redirs: ShellRedir[] | undefined): string[];
    summary(commands: FoundCommand[], asts: ShellScript[]): EffectResult | null;
    RULES: Record<string, any>;
  };
  AliasApp: { start(options: { onChange: () => void }): void; open(name?: string): void; addAll(list: { name: string; text: string }[]): boolean; get(): Map<string, string> };
  CommandAliases: {
    KEY: string;
    problem(name: string, text: string): string;
    load(): Map<string, string>;
    save(map: Map<string, string>): boolean;
    read(text: string): { name: string; text: string }[];
    lines(map: Map<string, string>): string;
  };
  CronApp: { start(): void; open(text: string): void; shown(): void };
  CommandExplain: { looksCron(src: string): boolean; fieldName(info: CommandInfo, node: ShellSimple, word: ShellWord, role: string): string; explain(src: string, options?: ExplainOptions): Explained; tidy(s: string): string };
  CommandComplete: { complete(src: string, at: number, opts?: { aliases?: Map<string, string>; script?: boolean; zsh?: boolean }): { start: number; prefix: string; items: { text: string; show: string; desc: string; tail: string }[]; common: string; note: string }; strings(src: string, zsh?: boolean): (at: number) => boolean };
  CommandKinds: {
    kindAt(now: Explained, at: number): Kind | null;
    kindOf(list: Explained[], code: string): Kind | null;
    KINDS: Record<string, [string, string, string]>;
  };
  KindApp: { watch(root: HTMLElement, spotOf: (target: Element) => { el: Element; base?: number; now?: Explained; kind?: Kind } | null): void; hide(): void };
  CompleteApp: { start(options: CompleteOptions): { close(): void } };
  CommandBuilder: Record<string, (...args: any[]) => any>;
  CommandExamples: { name: string; cat: string; cmd: string; [more: string]: any }[];
  CommandUsages: {
    LIST: string;
    pathOf(spec: any): string;
    levelOf(cmd: string, now?: Explained): EffectLevel | 'danger';
    textOf(cmd: string, now?: Explained): string;
    of(spec: any): CommandUsage[];
    some(spec: any, max: number): CommandUsage[];
    ofOption(specs: any[], opt: any, not?: string): CommandUsage[];
    one(specs: any[], opt?: any, not?: string): string;
  };
  ScriptFlow: {
    zshName(file: { name: string; text: string }): true | undefined;
    build(files: { name: string; text: string }[]): FlowProject;
    baseName(path: string): string;
    funcOf(project: FlowProject, call: ScriptCall): FlowFunc | null;
    funcsOf(project: FlowProject, call: Partial<ScriptCall>): FlowFunc[];
    funcLevel(project: FlowProject, f: FlowFunc): EffectLevel | null;
    eachBlock(blocks: FlowBlock[], fn: (block: FlowBlock) => void): void;
    treeOf(project: FlowProject): FlowTree[];
    changesOf(model: FlowFile, project: FlowProject): { block: FlowBlock; within: string; what: string[] }[];
    lineAt(model: FlowFile, at: number): number;
    passes(args: string[], params: FlowParam[]): { value: string; param: FlowParam | null; why: string; split?: boolean; after?: string }[];
    paramUse(p: FlowParam): string;
    paramName(name: string): string;
    resolve(files: { name: string }[], path: string): number;
  };
  ScriptExamples: { name: string; files: { name: string; text: string }[] }[];
  /** 版ごとに違う決まり。dom.js などの、PowerShell 版と同じ中身のファイルが使う */
  Own: { ID: string; SUBS: RegExp; SHELL: [string, string]; paintKinds(now: any, paint: (start: number, end: number, kind: string) => void): void };
  LocalHtml: { FILE_NAME: string; filesIn(html: string): string[]; build(html: string, files: Record<string, string>): string; download(): Promise<void>; available(): boolean };
  Dom: {
    paintText(src: string, keyAt: (i: number) => string): string;
    stepList(steps: Step[], link: (el: any, start: number, end: number) => any, badge?: (s: Step) => HTMLElement | null): HTMLElement;
    rowList(rows: Row[], link: (el: any, start: number, end: number) => any): HTMLElement;
    alertEls(warnings: Warning[], link: (el: any, start: number, end: number) => any, extra?: (w: Warning) => HTMLElement | null): HTMLElement[];
    esc(s: string): string;
    rich(s: string): string;
    h(tag: string, props?: Record<string, any> | null, ...kids: Child[]): any;
    isTouch(): boolean;
    toast(msg: string, undo?: () => void): void;
    copy(text: string, msg: string): Promise<void>;
    EFFECTS: Record<EffectLevel, [string, string]>;
    LEVELS: Record<WarningLevel, string>;
    effectBadge(level: EffectLevel, always?: boolean): HTMLElement | null;
    usageBadge(level: EffectLevel | 'danger'): HTMLElement | null;
    branches(list: any[], name?: string): HTMLElement;
    splitter(host: HTMLElement, key: string): void;
    pageEdges(): void;
    askSwap(what: { now: string; cmd: string; text: string }, yes: () => void): void;
    tokenKinds(now: Explained, n: number): string[];
    badMarks(errors: { start: number, end: number, incomplete?: boolean }[], n: number): boolean[];
    setSubs(view: string, list: { src: string; subs: SubRange[] }[]): void;
    subClass(depth: number): string;
    subMarks(subs: SubRange[], n: number): string[];
    markSubs(text: string): string;
  };
  ScriptApp: { start(options: { openCommand: (text: string) => void }): void; shown(): void; open(text: string): void };
}
