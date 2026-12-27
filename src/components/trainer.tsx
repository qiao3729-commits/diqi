import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Eye, EyeOff, LockKeyhole } from "lucide-react";
import {
  pressureLabel,
  scenarioById,
  scenarios,
  shuffle,
  type Scenario,
  type Tone,
} from "@/data/scenarios";
import {
  EMPTY_PROGRESS,
  formatWhen,
  loadProgress,
  removeAttempt,
  saveProgress,
  streakOf,
  upsertAttempt,
  type Attempt,
  type Checks,
  type Filter,
  type Progress,
} from "@/lib/progress";

const FILTERS: Filter[] = ["全部", "职场", "家人", "朋友", "亲密", "场面"];
const TONES: Tone[] = ["温和坚定", "轻巧挡回", "直接划界"];
const EMPTY_CHECKS: Checks = { clear: false, spare: false, line: false };

const inkButton =
  "inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-ink px-6 text-base font-medium text-on-ink transition-colors duration-200 hover:bg-ink-soft disabled:cursor-not-allowed disabled:bg-paper-2 disabled:text-muted";
const rustButton =
  "inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-rust px-6 text-base font-medium text-on-rust transition-colors duration-200 hover:bg-rust-deep disabled:cursor-not-allowed disabled:bg-paper-2 disabled:text-muted";
const ghostButton = "inline-flex min-h-11 items-center justify-center text-sm text-muted";

type View = "home" | "drill" | "done" | "review";

type Drill = {
  ids: string[];
  index: number;
  phase: "write" | "sealed" | "open";
  draft: string;
  answer: string;
  attemptId: string | null;
  sealedAt: number | null;
  checks: Checks;
  tone: Tone | null;
  finished: Finished[];
};

type Finished = {
  scenarioId: string;
  answer: string;
  checks: Checks;
  tone: Tone | null;
};

function substance(value: string) {
  return value.replace(/\s+/g, "").length;
}

function countFor(filter: Filter) {
  if (filter === "全部") return scenarios.length;
  return scenarios.filter((scenario) => scenario.category === filter).length;
}

function boundaryRate(attempts: Attempt[]) {
  const scored = attempts.filter((attempt) => attempt.checks);
  if (!scored.length) return "—";
  const held = scored.filter((attempt) => attempt.checks?.line).length;
  return `${Math.round((held / scored.length) * 100)}%`;
}

export function Trainer() {
  const [progress, setProgress] = useState<Progress>(EMPTY_PROGRESS);
  const [hydrated, setHydrated] = useState(false);
  const [view, setView] = useState<View>("home");
  const [returnTo, setReturnTo] = useState<View>("home");
  const [drill, setDrill] = useState<Drill | null>(null);

  useEffect(() => {
    setProgress(loadProgress());
    setHydrated(true);
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [view, drill?.index]);

  function patch(recipe: (current: Progress) => Progress) {
    setProgress((current) => {
      const next = recipe(current);
      saveProgress(next);
      return next;
    });
  }

  function chooseFilter(category: Filter) {
    patch((current) => ({ ...current, category }));
  }

  function chooseSize(roundSize: 3 | 5) {
    patch((current) => ({ ...current, roundSize }));
  }

  function startRound() {
    const pool = scenarios.filter(
      (scenario) => progress.category === "全部" || scenario.category === progress.category,
    );
    const ids = shuffle(pool)
      .slice(0, Math.min(progress.roundSize, pool.length))
      .map((scenario) => scenario.id);
    setDrill({
      ids,
      index: 0,
      phase: "write",
      draft: "",
      answer: "",
      attemptId: null,
      sealedAt: null,
      checks: EMPTY_CHECKS,
      tone: null,
      finished: [],
    });
    setView("drill");
  }

  function remember(attempt: Attempt) {
    patch((current) => upsertAttempt(current, attempt));
  }

  function forget(id: string) {
    patch((current) => removeAttempt(current, id));
  }

  function openReview(from: View) {
    setReturnTo(from);
    setView("review");
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col px-5 py-8 sm:px-8 sm:py-12">
      {view === "home" && (
        <Home
          progress={progress}
          hydrated={hydrated}
          onFilter={chooseFilter}
          onSize={chooseSize}
          onStart={startRound}
          onReview={() => openReview("home")}
        />
      )}
      {view === "drill" && drill && (
        <DrillView
          drill={drill}
          setDrill={setDrill}
          onLeave={() => setView("home")}
          onDone={() => setView("done")}
          remember={remember}
          forget={forget}
          category={progress.category}
        />
      )}
      {view === "done" && drill && (
        <Done
          drill={drill}
          onAgain={startRound}
          onHome={() => setView("home")}
          onReview={() => openReview("done")}
        />
      )}
      {view === "review" && (
        <Review
          attempts={progress.attempts}
          onBack={() => setView(returnTo)}
          onReveal={(attempt) =>
            remember({
              ...attempt,
              revealed: true,
              checks: attempt.checks ?? EMPTY_CHECKS,
            })
          }
        />
      )}
    </main>
  );
}

function Home({
  progress,
  hydrated,
  onFilter,
  onSize,
  onStart,
  onReview,
}: {
  progress: Progress;
  hydrated: boolean;
  onFilter: (filter: Filter) => void;
  onSize: (size: 3 | 5) => void;
  onStart: () => void;
  onReview: () => void;
}) {
  const available = countFor(progress.category);
  const round = Math.min(progress.roundSize, available);
  const latest = progress.attempts[0];

  return (
    <div className="flex flex-1 flex-col gap-10">
      <header className="flex flex-col gap-4">
        <p className="text-sm font-medium tracking-wide text-rust">临场应答</p>
        <h1 className="font-serif text-5xl text-balance text-ink sm:text-6xl">底气</h1>
        <p className="max-w-prose text-pretty text-lg leading-relaxed text-ink">
          别人把你放在一句不好接的话里。先自己说。说完了，再打开站得住的回复。
        </p>
      </header>

      <section className="grid grid-cols-3 gap-3 border-y border-line py-4" aria-label="练习记录">
        <Stat label="连续" value={hydrated ? String(streakOf(progress.days)) : "—"} />
        <Stat label="已练" value={hydrated ? String(progress.attempts.length) : "—"} />
        <Stat label="守住边界" value={hydrated ? boundaryRate(progress.attempts) : "—"} />
      </section>

      <section className="flex flex-col">
        <h2 className="text-sm font-medium text-muted">这一轮怎么练</h2>
        <ol className="mt-2 divide-y divide-line border-b border-line">
          {[
            ["读到那句话", "对方正在堵你，或者把你推向认错。"],
            ["先写下你的", "合适的说法先藏着。你不封存，就打不开。"],
            ["再打开对照", "看边界怎么说。不是背台词，是改掉顺口的讨好。"],
          ].map(([title, body], index) => (
            <li key={title} className="flex gap-4 py-3">
              <span className="font-serif text-lg tabular-nums text-rust">0{index + 1}</span>
              <span>
                <span className="block font-medium text-ink">{title}</span>
                <span className="mt-1 block text-sm leading-relaxed text-muted">{body}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-medium text-muted">今天练哪一类</h2>
        <div className="flex flex-wrap gap-2">
          {FILTERS.map((filter) => {
            const on = progress.category === filter;
            return (
              <button
                key={filter}
                type="button"
                aria-pressed={on}
                disabled={!hydrated}
                onClick={() => onFilter(filter)}
                className={
                  on
                    ? "min-h-11 rounded-full border border-ink bg-ink px-4 text-sm text-on-ink"
                    : "min-h-11 rounded-full border border-line bg-card px-4 text-sm text-ink"
                }
              >
                {filter}
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-2">
          {([3, 5] as const).map((size) => {
            const on = progress.roundSize === size;
            return (
              <button
                key={size}
                type="button"
                aria-pressed={on}
                disabled={!hydrated}
                onClick={() => onSize(size)}
                className={
                  on
                    ? "min-h-11 rounded-full border border-ink bg-ink px-4 text-sm text-on-ink"
                    : "min-h-11 rounded-full border border-line bg-card px-4 text-sm text-ink"
                }
              >
                {size} 题
              </button>
            );
          })}
        </div>
        <p className="text-sm text-muted">
          这一类 {available} 题
          {available < progress.roundSize ? `，这轮会练满现有的 ${round} 题` : ""}。
        </p>
      </section>

      <div className="mt-auto flex flex-col gap-3">
        {latest && (
          <p className="text-sm leading-relaxed text-muted">
            上一句你说：{latest.answer.length > 36 ? `${latest.answer.slice(0, 36)}…` : latest.answer}
          </p>
        )}
        <button type="button" className={rustButton} disabled={!hydrated || round === 0} onClick={onStart}>
          开始这 {round} 题
          <ArrowRight className="h-4 w-4" aria-hidden />
        </button>
        {progress.attempts.length > 0 && (
          <button type="button" className={ghostButton} onClick={onReview}>
            回看我说过的话
          </button>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 font-serif text-3xl tabular-nums text-ink">{value}</p>
    </div>
  );
}

function DrillView({
  drill,
  setDrill,
  onLeave,
  onDone,
  remember,
  forget,
  category,
}: {
  drill: Drill;
  setDrill: (next: Drill) => void;
  onLeave: () => void;
  onDone: () => void;
  remember: (attempt: Attempt) => void;
  forget: (id: string) => void;
  category: Filter;
}) {
  const scenario = scenarioById(drill.ids[drill.index] ?? "");
  const repliesRef = useRef<HTMLDivElement | null>(null);
  const length = substance(drill.draft);
  const canSeal = length >= 4;

  useEffect(() => {
    if (drill.phase !== "open") return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    repliesRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }, [drill.phase, drill.index]);

  if (!scenario) return null;
  const scene = scenario;

  function resetWrite(next: Partial<Drill>) {
    setDrill({
      ...drill,
      phase: "write",
      draft: drill.answer || drill.draft,
      answer: "",
      attemptId: null,
      sealedAt: null,
      checks: EMPTY_CHECKS,
      tone: null,
      ...next,
    });
  }

  function seal() {
    if (!canSeal) return;
    const answer = drill.draft.trim();
    const sealedAt = Date.now();
    const attemptId = `${scene.id}-${sealedAt}`;
    remember({
      id: attemptId,
      scenarioId: scene.id,
      answer,
      revealed: false,
      checks: null,
      tone: null,
      at: sealedAt,
    });
    setDrill({ ...drill, phase: "sealed", answer, attemptId, sealedAt, draft: answer });
  }

  function unseal() {
    if (drill.attemptId) forget(drill.attemptId);
    setDrill({
      ...drill,
      phase: "write",
      draft: drill.answer,
      answer: "",
      attemptId: null,
      sealedAt: null,
    });
  }

  function openReplies() {
    if (!drill.attemptId) return;
    remember({
      id: drill.attemptId,
      scenarioId: scene.id,
      answer: drill.answer,
      revealed: true,
      checks: drill.checks,
      tone: drill.tone,
      at: drill.sealedAt ?? Date.now(),
    });
    setDrill({ ...drill, phase: "open" });
  }

  function updateOpen(next: Partial<Pick<Drill, "checks" | "tone">>) {
    const checks = next.checks ?? drill.checks;
    const tone = next.tone === undefined ? drill.tone : next.tone;
    if (drill.attemptId) {
      remember({
        id: drill.attemptId,
        scenarioId: scene.id,
        answer: drill.answer,
        revealed: true,
        checks,
        tone,
        at: drill.sealedAt ?? Date.now(),
      });
    }
    setDrill({ ...drill, checks, tone });
  }

  function skip() {
    const used = new Set(drill.ids);
    const pool = scenarios.filter((item) => {
      if (used.has(item.id)) return false;
      return category === "全部" || item.category === category;
    });
    if (pool.length) {
      const replacement = pool[Math.floor(Math.random() * pool.length)]!;
      const ids = drill.ids.slice();
      ids[drill.index] = replacement.id;
      resetWrite({ ids, draft: "" });
      return;
    }
    const ids = drill.ids.filter((_, index) => index !== drill.index);
    if (!ids.length) {
      if (drill.finished.length) onDone();
      else onLeave();
      return;
    }
    if (drill.index >= ids.length) {
      if (drill.finished.length) onDone();
      else onLeave();
      return;
    }
    resetWrite({ ids, draft: "" });
  }

  function goNext() {
    const finished = [
      ...drill.finished,
      {
        scenarioId: scene.id,
        answer: drill.answer,
        checks: drill.checks,
        tone: drill.tone,
      },
    ];
    if (drill.index + 1 >= drill.ids.length) {
      setDrill({ ...drill, finished });
      onDone();
      return;
    }
    setDrill({
      ...drill,
      finished,
      index: drill.index + 1,
      phase: "write",
      draft: "",
      answer: "",
      attemptId: null,
      sealedAt: null,
      checks: EMPTY_CHECKS,
      tone: null,
    });
  }

  const last = drill.index + 1 >= drill.ids.length;

  return (
    <form
      className="flex flex-1 flex-col gap-8"
      onSubmit={(event) => {
        event.preventDefault();
        if (drill.phase === "write") seal();
        else if (drill.phase === "sealed") openReplies();
        else goNext();
      }}
    >
      <header className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <button type="button" className={ghostButton} onClick={onLeave}>
            <ArrowLeft className="h-4 w-4" aria-hidden />
            返回
          </button>
          <p className="text-sm tabular-nums text-muted">
            {drill.index + 1} / {drill.ids.length}
          </p>
        </div>
        <div className="flex gap-1" aria-hidden>
          {drill.ids.map((id, index) => (
            <span
              key={`${id}-${index}`}
              className={
                index < drill.index
                  ? "h-1 flex-1 rounded-full bg-ink"
                  : index === drill.index
                    ? "h-1 flex-1 rounded-full bg-rust"
                    : "h-1 flex-1 rounded-full bg-line"
              }
            />
          ))}
        </div>
        <p className="text-sm text-muted">
          {scenario.category} · {pressureLabel(scenario.pressure)}
        </p>
      </header>

      <figure className="border-l-2 border-rust pl-4">
        <blockquote>
          <p className="font-serif text-2xl leading-snug text-balance text-ink sm:text-3xl">{scenario.line}</p>
        </blockquote>
        <figcaption className="mt-3 text-sm text-muted">
          {scenario.who} · {scenario.place}
        </figcaption>
      </figure>

      <dl className="grid gap-4 sm:grid-cols-2">
        <div className="border-t border-line pt-3">
          <dt className="text-sm text-muted">对方想让你</dt>
          <dd className="mt-1 text-pretty leading-relaxed text-ink">{scenario.want}</dd>
        </div>
        <div className="border-t border-line pt-3">
          <dt className="text-sm text-muted">你要守住</dt>
          <dd className="mt-1 text-pretty leading-relaxed text-ink">{scenario.goal}</dd>
        </div>
      </dl>

      {drill.phase === "write" ? (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="reply" className="text-sm font-medium text-ink">
              你会怎么说
            </label>
            <span className="inline-flex items-center gap-1 text-sm text-muted">
              <EyeOff className="h-4 w-4" aria-hidden />
              合适回复已隐藏
            </span>
          </div>
          <textarea
            id="reply"
            value={drill.draft}
            onChange={(event) => setDrill({ ...drill, draft: event.target.value })}
            onKeyDown={(event) => {
              if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                event.preventDefault();
                seal();
              }
            }}
            rows={5}
            placeholder="写你会当场说出口的那句。短可以，但要是完整的话。"
            className="w-full resize-y rounded-2xl border border-line bg-card px-4 py-3 text-base leading-relaxed text-ink outline-none placeholder:text-muted focus:border-rust"
          />
          <div className="flex items-center justify-between gap-3">
            <p className={length > 0 && !canSeal ? "text-sm text-rust" : "text-sm text-muted"}>
              {length > 0 && !canSeal ? "再写完整一点，至少一句能说出口的话。" : "封存之后，才能查看合适的回复。"}
            </p>
            <p className="text-sm tabular-nums text-muted">{length} 字</p>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-line bg-paper-2 px-4 py-4 text-ink">
          <p className="inline-flex items-center gap-2 text-sm text-sage">
            <LockKeyhole className="h-4 w-4" aria-hidden />
            你封存的原话
          </p>
          <p className="mt-3 whitespace-pre-wrap text-pretty leading-relaxed">{drill.answer}</p>
        </div>
      )}

      {drill.phase === "open" && (
        <div ref={repliesRef}>
          <Replies
            scenario={scenario}
            checks={drill.checks}
            tone={drill.tone}
            onChecks={(checks) => updateOpen({ checks })}
            onTone={(tone) => updateOpen({ tone })}
          />
        </div>
      )}

      <div className="sticky bottom-0 mt-auto flex flex-col gap-2 border-t border-line bg-paper py-4">
        {drill.phase === "write" && (
          <button type="submit" className={inkButton} disabled={!canSeal}>
            <LockKeyhole className="h-4 w-4" aria-hidden />
            封存这句
          </button>
        )}
        {drill.phase === "sealed" && (
          <>
            <p className="text-sm text-muted">这就是你会说出口的话。准备好了再看。</p>
            <button type="submit" className={rustButton}>
              <Eye className="h-4 w-4" aria-hidden />
              查看合适的回复
            </button>
          </>
        )}
        {drill.phase === "open" && (
          <button type="submit" className={inkButton}>
            {last ? "完成本轮" : "下一题"}
            <ArrowRight className="h-4 w-4" aria-hidden />
          </button>
        )}
        {drill.phase === "write" && (
          <button type="button" className={ghostButton} onClick={skip}>
            这题先换掉
          </button>
        )}
        {drill.phase === "sealed" && (
          <button type="button" className={ghostButton} onClick={unseal}>
            解开，再改一句
          </button>
        )}
      </div>
    </form>
  );
}

function Replies({
  scenario,
  checks,
  tone,
  onChecks,
  onTone,
}: {
  scenario: Scenario;
  checks: Checks;
  tone: Tone | null;
  onChecks: (checks: Checks) => void;
  onTone: (tone: Tone) => void;
}) {
  const marks: { key: keyof Checks; label: string }[] = [
    { key: "clear", label: "意思说清了" },
    { key: "spare", label: "没有多余道歉" },
    { key: "line", label: "边界守住了" },
  ];

  return (
    <section aria-live="polite" className="flex scroll-mt-6 flex-col gap-5">
      <div>
        <h2 className="font-serif text-2xl text-ink">站得住的说法</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          三句都不是标准答案。看它们有没有接住请求、说清边界，把道歉只用在你真的做错的地方。
        </p>
      </div>
      <div className="flex flex-col gap-3">
        {scenario.replies.map((reply) => (
          <article key={reply.tone} className="rounded-2xl border border-line bg-card px-4 py-4 text-ink">
            <h3 className="text-sm font-medium text-rust">{reply.tone}</h3>
            <p className="mt-2 text-pretty leading-relaxed">{reply.text}</p>
          </article>
        ))}
      </div>
      <article className="rounded-2xl border border-dashed border-line bg-paper-2 px-4 py-4 text-ink">
        <h3 className="text-sm font-medium text-muted">顺口滑下去，往往会这样</h3>
        <p className="mt-2 text-pretty leading-relaxed">{scenario.weak}</p>
      </article>
      <div className="border-t border-line pt-4">
        <p className="text-sm font-medium text-sage">{scenario.move}</p>
        <p className="mt-2 text-pretty leading-relaxed text-ink">{scenario.joint}</p>
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm text-muted">对照你刚才那句</legend>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          {marks.map((mark) => {
            const on = checks[mark.key];
            return (
              <button
                key={mark.key}
                type="button"
                aria-pressed={on}
                onClick={() => onChecks({ ...checks, [mark.key]: !on })}
                className={
                  on
                    ? "min-h-11 rounded-full border border-sage bg-sage-soft px-4 text-sm text-sage"
                    : "min-h-11 rounded-full border border-line bg-card px-4 text-sm text-ink"
                }
              >
                {mark.label}
              </button>
            );
          })}
        </div>
      </fieldset>
      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm text-muted">哪一种更接近你想成为的说法</legend>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          {TONES.map((item) => {
            const on = tone === item;
            return (
              <button
                key={item}
                type="button"
                aria-pressed={on}
                onClick={() => onTone(item)}
                className={
                  on
                    ? "min-h-11 rounded-full border border-ink bg-ink px-4 text-sm text-on-ink"
                    : "min-h-11 rounded-full border border-line bg-card px-4 text-sm text-ink"
                }
              >
                {item}
              </button>
            );
          })}
        </div>
      </fieldset>
    </section>
  );
}

function Done({
  drill,
  onAgain,
  onHome,
  onReview,
}: {
  drill: Drill;
  onAgain: () => void;
  onHome: () => void;
  onReview: () => void;
}) {
  return (
    <div className="flex flex-1 flex-col gap-8">
      <header className="flex flex-col gap-3">
        <p className="text-sm font-medium text-rust">这一轮说完了</p>
        <h1 className="font-serif text-4xl text-balance text-ink">你先开口了 {drill.finished.length} 次</h1>
        <p className="text-pretty leading-relaxed text-muted">
          合适的说法是对照，不是台词本。下次仍然用你自己的嘴说，只是少一点顺口的道歉。
        </p>
      </header>
      <ol className="flex flex-col divide-y divide-line border-y border-line">
        {drill.finished.map((item, index) => {
          const scenario = scenarioById(item.scenarioId);
          if (!scenario) return null;
          const tags = [
            item.checks.clear ? "说清了" : null,
            item.checks.spare ? "没多余道歉" : null,
            item.checks.line ? "守住边界" : null,
            item.tone,
          ].filter(Boolean);
          return (
            <li key={`${item.scenarioId}-${index}`} className="flex flex-col gap-2 py-4">
              <p className="text-sm text-muted">
                {scenario.who} · {scenario.category}
              </p>
              <p className="font-serif text-lg leading-snug text-balance text-ink">{scenario.line}</p>
              <p className="text-pretty leading-relaxed text-ink">你说：{item.answer}</p>
              <p className="text-sm text-muted">{tags.length ? tags.join(" · ") : "这题没给自己打分"}</p>
            </li>
          );
        })}
      </ol>
      <div className="mt-auto flex flex-col gap-2">
        <button type="button" className={rustButton} onClick={onAgain}>
          再来一轮
          <ArrowRight className="h-4 w-4" aria-hidden />
        </button>
        <button type="button" className={ghostButton} onClick={onReview}>
          回看我说过的话
        </button>
        <button type="button" className={ghostButton} onClick={onHome}>
          回首页
        </button>
      </div>
    </div>
  );
}

function Review({
  attempts,
  onBack,
  onReveal,
}: {
  attempts: Attempt[];
  onBack: () => void;
  onReveal: (attempt: Attempt) => void;
}) {
  return (
    <div className="flex flex-1 flex-col gap-6">
      <header className="flex flex-col gap-4">
        <button type="button" className={`${ghostButton} self-start`} onClick={onBack}>
          <ArrowLeft className="h-4 w-4" aria-hidden />
          返回
        </button>
        <h1 className="font-serif text-4xl text-ink">我说过的话</h1>
        <p className="text-sm leading-relaxed text-muted">只保留你先写下来的原话。没打开过的回复，现在仍然可以查看。</p>
      </header>
      {attempts.length === 0 ? (
        <p className="border-t border-line pt-4 leading-relaxed text-muted">还没有。先去封存一句你自己的话。</p>
      ) : (
        <ol className="flex flex-col divide-y divide-line border-t border-line">
          {attempts.map((attempt) => {
            const scenario = scenarioById(attempt.scenarioId);
            if (!scenario) return null;
            return (
              <li key={attempt.id} className="flex flex-col gap-3 py-5">
                <p className="text-sm text-muted">
                  {formatWhen(attempt.at)} · {scenario.category} · {scenario.who}
                </p>
                <p className="font-serif text-xl leading-snug text-balance text-ink">{scenario.line}</p>
                <p className="whitespace-pre-wrap text-pretty leading-relaxed text-ink">你说：{attempt.answer}</p>
                {attempt.revealed ? (
                  <details className="group">
                    <summary className="min-h-11 list-none text-sm font-medium text-rust">合适的回复</summary>
                    <div className="mt-3 flex flex-col gap-3">
                      {scenario.replies.map((reply) => (
                        <p key={reply.tone} className="text-pretty leading-relaxed text-ink">
                          <span className="text-rust">{reply.tone}。 </span>
                          {reply.text}
                        </p>
                      ))}
                      <p className="text-pretty leading-relaxed text-muted">顺口会变成：{scenario.weak}</p>
                      <p className="text-pretty leading-relaxed text-ink">
                        {scenario.move}。{scenario.joint}
                      </p>
                    </div>
                  </details>
                ) : (
                  <button type="button" className={`${rustButton} mt-1`} onClick={() => onReveal(attempt)}>
                    <Eye className="h-4 w-4" aria-hidden />
                    查看合适的回复
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
