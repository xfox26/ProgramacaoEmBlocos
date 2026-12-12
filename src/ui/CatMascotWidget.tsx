import type { CatMood } from '../types';
import styles from './CatMascotWidget.module.css';

export interface CatMascotWidgetProps {
  mood: CatMood;
  speechText?: string | null;
  speechTone?: 'hint' | 'error' | 'cheer';
  isHardcore?: boolean;
  onClickMascot?: () => void;
  onDismissSpeech?: () => void;
}

const MOOD_ARIA_LABELS: Record<CatMood, string> = {
  neutral: 'Gatinho Aventureiro pronto para começar',
  curious: 'Gatinho Aventureiro curioso explorando o caminho',
  determined: 'Gatinho Aventureiro determinado em missão',
  scared: 'Gatinho Aventureiro assustado',
  dizzy: 'Gatinho Aventureiro tontinho após esbarrar',
  happy: 'Gatinho Aventureiro super feliz',
  hint: 'Gatinho Aventureiro teve uma ideia brilhante',
};

const MOOD_CLASS_MAP: Record<CatMood, string> = {
  neutral: styles.moodNeutral ?? '',
  curious: styles.moodCurious ?? '',
  determined: styles.moodDetermined ?? '',
  scared: styles.moodScared ?? '',
  dizzy: styles.moodDizzy ?? '',
  happy: styles.moodHappy ?? '',
  hint: styles.moodHint ?? '',
};

export function CatMascotWidget({
  mood,
  speechText,
  speechTone = 'cheer',
  isHardcore = false,
  onClickMascot,
  onDismissSpeech,
}: CatMascotWidgetProps) {
  const showHeadband = isHardcore || mood === 'determined';
  const moodClass = MOOD_CLASS_MAP[mood] ?? '';
  const hasSpeech = Boolean(speechText && speechText.trim().length > 0);

  const toneClass =
    speechTone === 'hint'
      ? styles.bubbleHint
      : speechTone === 'error'
        ? styles.bubbleError
        : styles.bubbleCheer;

  const buttonTitle = onClickMascot
    ? 'Clique no Gatinho Aventureiro para pedir uma dica ou ouvir um miau!'
    : MOOD_ARIA_LABELS[mood];

  return (
    <div className={styles.root} data-mood={mood} data-hardcore={isHardcore ? 'true' : 'false'}>
      <div className={styles.medallionWrap}>
        <button
          id="btn-cat-mascot"
          type="button"
          className={[
            styles.medallion,
            moodClass,
            isHardcore ? styles.medallionHardcore : '',
          ]
            .filter(Boolean)
            .join(' ')}
          onClick={onClickMascot}
          aria-label={
            onClickMascot
              ? `${MOOD_ARIA_LABELS[mood]}. Clique para interagir ou pedir dica.`
              : MOOD_ARIA_LABELS[mood]
          }
          title={buttonTitle}
        >
          <span className={styles.medallionShine} aria-hidden="true" />
          <svg
            className={styles.catSvg}
            viewBox="0 0 64 64"
            width="52"
            height="52"
            aria-hidden="true"
            focusable="false"
          >
            <defs>
              <linearGradient id="catFurGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#ffad5c" />
                <stop offset="55%" stopColor="#f28c38" />
                <stop offset="100%" stopColor="#de7420" />
              </linearGradient>
              <linearGradient id="catHeadbandFire" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#ff4d1a" />
                <stop offset="50%" stopColor="#ff7b1c" />
                <stop offset="100%" stopColor="#ffb703" />
              </linearGradient>
              <linearGradient id="catHeadbandAdventure" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#f97316" />
                <stop offset="50%" stopColor="#fb923c" />
                <stop offset="100%" stopColor="#f59e0b" />
              </linearGradient>
            </defs>

            {/* Headband fluttering ribbons behind right ear */}
            {showHeadband ? (
              <g className={styles.headbandTails}>
                <path
                  d="M 51 27 Q 59 23 62 27 Q 58 30 52 31 Z"
                  fill={isHardcore ? '#ff5a1f' : '#f97316'}
                  stroke="#9a3412"
                  strokeWidth="1.2"
                  strokeLinejoin="round"
                />
                <path
                  d="M 50 30 Q 57 31 60 36 Q 55 36 49 33 Z"
                  fill={isHardcore ? '#ff922b' : '#fb923c'}
                  stroke="#9a3412"
                  strokeWidth="1.2"
                  strokeLinejoin="round"
                />
              </g>
            ) : null}

            {/* Ears */}
            <g className={mood === 'curious' ? styles.earsCurious : undefined}>
              {/* Left ear */}
              <path
                d="M 13 28 L 11 10 Q 11 7 14 9 L 27 19 Z"
                fill="url(#catFurGrad)"
                stroke="#a84e10"
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
              <path d="M 15 24 L 14.5 13.5 L 23 19.5 Z" fill="#ffb3c6" />

              {/* Right ear */}
              <path
                d="M 51 28 L 53 10 Q 53 7 50 9 L 37 19 Z"
                fill="url(#catFurGrad)"
                stroke="#a84e10"
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
              <path d="M 49 24 L 49.5 13.5 L 41 19.5 Z" fill="#ffb3c6" />
            </g>

            {/* Main head */}
            <ellipse
              cx="32"
              cy="37"
              rx="21.5"
              ry="18.5"
              fill="url(#catFurGrad)"
              stroke="#a84e10"
              strokeWidth="2.2"
            />

            {/* Soft crown highlight */}
            <ellipse cx="32" cy="24.5" rx="11" ry="4" fill="rgba(255,255,255,0.22)" />

            {/* Forehead tabby stripes (hidden neatly if headband sits right over them, partially visible above) */}
            <g stroke="#c45c12" strokeWidth="2.3" strokeLinecap="round">
              <line x1="32" y1="19.5" x2="32" y2="24" />
              <line x1="26.5" y1="20.5" x2="27.5" y2="24.5" />
              <line x1="37.5" y1="20.5" x2="36.5" y2="24.5" />
            </g>

            {/* Adventure / Hardcore headband */}
            {showHeadband ? (
              <g>
                <path
                  d="M 11.2 29.5 Q 32 22.5 52.8 29.5 L 53.5 34.2 Q 32 27.6 10.5 34.2 Z"
                  fill={isHardcore ? 'url(#catHeadbandFire)' : 'url(#catHeadbandAdventure)'}
                  stroke="#9a3412"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                />
                {/* Center golden crest / flame */}
                {isHardcore ? (
                  <path
                    d="M 32 24.4 C 33.8 26.4 34.6 28 33.8 29.7 C 33.2 30.8 30.8 30.8 30.2 29.7 C 29.4 28 30.2 26.4 32 24.4 Z"
                    fill="#ffe066"
                    stroke="#b45309"
                    strokeWidth="1"
                  />
                ) : (
                  <circle
                    cx="32"
                    cy="28"
                    r="2.4"
                    fill="#ffe066"
                    stroke="#b45309"
                    strokeWidth="1"
                  />
                )}
              </g>
            ) : null}

            {/* Cream muzzle & lower cheeks */}
            <ellipse cx="32" cy="44.5" rx="13.5" ry="9.2" fill="#fff5e4" />
            <ellipse cx="26.5" cy="44.8" rx="5.2" ry="4.4" fill="#fff9ef" />
            <ellipse cx="37.5" cy="44.8" rx="5.2" ry="4.4" fill="#fff9ef" />

            {/* Side cheek stripes */}
            <g stroke="#c45c12" strokeWidth="1.7" strokeLinecap="round" opacity="0.75">
              <line x1="12.5" y1="38.5" x2="16.5" y2="39.5" />
              <line x1="12.5" y1="42.5" x2="16.5" y2="42.5" />
              <line x1="51.5" y1="38.5" x2="47.5" y2="39.5" />
              <line x1="51.5" y1="42.5" x2="47.5" y2="42.5" />
            </g>

            {/* Whiskers */}
            <g stroke="#8a4718" strokeWidth="1.4" strokeLinecap="round" opacity="0.82">
              <line x1="7.5" y1="42" x2="16" y2="43.2" />
              <line x1="8" y1="46.5" x2="16.5" y2="46" />
              <line x1="56.5" y1="42" x2="48" y2="43.2" />
              <line x1="56" y1="46.5" x2="47.5" y2="46" />
            </g>

            {/* Rosy cheeks (extra vibrant when happy or hint) */}
            <ellipse
              cx="19.5"
              cy="43.5"
              rx={mood === 'happy' ? 4.4 : 3.4}
              ry={mood === 'happy' ? 2.6 : 2}
              fill="#ff7aa2"
              opacity={mood === 'happy' ? 0.72 : mood === 'hint' ? 0.52 : 0.34}
            />
            <ellipse
              cx="44.5"
              cy="43.5"
              rx={mood === 'happy' ? 4.4 : 3.4}
              ry={mood === 'happy' ? 2.6 : 2}
              fill="#ff7aa2"
              opacity={mood === 'happy' ? 0.72 : mood === 'hint' ? 0.52 : 0.34}
            />

            {/* EYES BY MOOD */}
            {mood === 'happy' ? (
              <g fill="none" stroke="#2c1d12" strokeWidth="3" strokeLinecap="round">
                <path d="M 19 37.5 Q 23.2 32 27.4 37.5" />
                <path d="M 36.6 37.5 Q 40.8 32 45 37.5" />
              </g>
            ) : mood === 'dizzy' ? (
              <g fill="none" stroke="#2c1d12" strokeWidth="2.8" strokeLinecap="round">
                <line x1="19.5" y1="33.5" x2="26.5" y2="40.5" />
                <line x1="26.5" y1="33.5" x2="19.5" y2="40.5" />
                <line x1="37.5" y1="33.5" x2="44.5" y2="40.5" />
                <line x1="44.5" y1="33.5" x2="37.5" y2="40.5" />
              </g>
            ) : mood === 'scared' ? (
              <g>
                <circle cx="23" cy="36.5" r="5.2" fill="#ffffff" stroke="#2c1d12" strokeWidth="2" />
                <circle cx="41" cy="36.5" r="5.2" fill="#ffffff" stroke="#2c1d12" strokeWidth="2" />
                <circle cx="23" cy="36.8" r="1.9" fill="#1e1b24" />
                <circle cx="41" cy="36.8" r="1.9" fill="#1e1b24" />
                <circle cx="22.1" cy="35.6" r="0.8" fill="#ffffff" />
                <circle cx="40.1" cy="35.6" r="0.8" fill="#ffffff" />
                {/* Worried eyebrows */}
                <path
                  d="M 18 30.2 Q 22 28.4 26.5 30.2"
                  fill="none"
                  stroke="#7c3a10"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <path
                  d="M 37.5 30.2 Q 42 28.4 46 30.2"
                  fill="none"
                  stroke="#7c3a10"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                {/* Sweat drop */}
                <path
                  d="M 49.5 27 C 52 31 53.5 33.6 51.8 35.8 C 50.5 37.2 48.2 37.2 47.2 35.8 C 45.8 33.8 47.4 30.8 49.5 27 Z"
                  fill="#60a5fa"
                  stroke="#1d4ed8"
                  strokeWidth="1.2"
                />
                <circle cx="48.8" cy="33.2" r="1" fill="#e0f2fe" />
              </g>
            ) : mood === 'determined' ? (
              <g>
                <ellipse cx="23" cy="37.2" rx="3.9" ry="4.1" fill="#231914" />
                <ellipse cx="41" cy="37.2" rx="3.9" ry="4.1" fill="#231914" />
                <circle cx="21.7" cy="35.6" r="1.4" fill="#ffffff" />
                <circle cx="39.7" cy="35.6" r="1.4" fill="#ffffff" />
                {/* Bold angled determined eyebrows */}
                <path
                  d="M 17.5 31.8 L 27.6 34.8"
                  fill="none"
                  stroke="#5c2808"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />
                <path
                  d="M 46.5 31.8 L 36.4 34.8"
                  fill="none"
                  stroke="#5c2808"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />
              </g>
            ) : mood === 'curious' ? (
              <g>
                <circle cx="23" cy="36.5" r="4.5" fill="#231914" />
                <circle cx="41" cy="36.5" r="4.5" fill="#231914" />
                {/* Looking slightly up-right */}
                <circle cx="24.3" cy="34.8" r="1.8" fill="#ffffff" />
                <circle cx="42.3" cy="34.8" r="1.8" fill="#ffffff" />
                <circle cx="21.4" cy="38.2" r="0.9" fill="#ffffff" opacity="0.8" />
                <circle cx="39.4" cy="38.2" r="0.9" fill="#ffffff" opacity="0.8" />
                {/* Curious tilted brow */}
                <path
                  d="M 37.5 29.8 Q 41.5 28 45.5 30.2"
                  fill="none"
                  stroke="#7c3a10"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </g>
            ) : mood === 'hint' ? (
              <g>
                <circle cx="23" cy="36.5" r="4.3" fill="#231914" />
                <circle cx="41" cy="36.5" r="4.3" fill="#231914" />
                {/* Bright starry eyes glancing toward the lightbulb */}
                <circle cx="24.4" cy="34.7" r="1.7" fill="#fff7cc" />
                <circle cx="42.4" cy="34.7" r="1.7" fill="#fff7cc" />
                <circle cx="21.6" cy="38.2" r="0.9" fill="#ffffff" />
                <circle cx="39.6" cy="38.2" r="0.9" fill="#ffffff" />
              </g>
            ) : (
              /* neutral */
              <g>
                <ellipse cx="23" cy="36.6" rx="4.1" ry="4.4" fill="#231914" />
                <ellipse cx="41" cy="36.6" rx="4.1" ry="4.4" fill="#231914" />
                <circle cx="21.6" cy="34.9" r="1.6" fill="#ffffff" />
                <circle cx="39.6" cy="34.9" r="1.6" fill="#ffffff" />
                <circle cx="24.3" cy="38.3" r="0.85" fill="#ffffff" opacity="0.8" />
                <circle cx="42.3" cy="38.3" r="0.85" fill="#ffffff" opacity="0.8" />
              </g>
            )}

            {/* Cute pink nose */}
            <path d="M 29.6 41.2 Q 32 40.3 34.4 41.2 L 32 43.8 Z" fill="#ff6b96" />

            {/* MOUTH BY MOOD */}
            {mood === 'happy' ? (
              <g>
                <path
                  d="M 26.8 44.6 Q 32 50.8 37.2 44.6 Z"
                  fill="#c92a49"
                  stroke="#2c1d12"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                />
                <ellipse cx="32" cy="48.1" rx="2.6" ry="1.5" fill="#ff8fab" />
              </g>
            ) : mood === 'scared' ? (
              <path
                d="M 27.5 47.5 Q 29.7 45.2 32 47.5 Q 34.3 49.8 36.5 47.5"
                fill="none"
                stroke="#2c1d12"
                strokeWidth="2"
                strokeLinecap="round"
              />
            ) : mood === 'dizzy' ? (
              <path
                d="M 27 47.2 Q 29.5 45 32 47.2 Q 34.5 49.4 37 47.2"
                fill="none"
                stroke="#2c1d12"
                strokeWidth="2"
                strokeLinecap="round"
              />
            ) : mood === 'curious' ? (
              <circle
                cx="32"
                cy="47.2"
                r="2.2"
                fill="#ff8fab"
                stroke="#2c1d12"
                strokeWidth="1.6"
              />
            ) : mood === 'determined' ? (
              <path
                d="M 27.5 46.4 Q 32 48.6 36.8 45.4"
                fill="none"
                stroke="#2c1d12"
                strokeWidth="2.1"
                strokeLinecap="round"
              />
            ) : (
              /* neutral & hint classic :3 cat smile */
              <path
                d="M 27.2 45.6 Q 29.6 48.4 32 45.6 Q 34.4 48.4 36.8 45.6"
                fill="none"
                stroke="#2c1d12"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
          </svg>
        </button>

        {/* Floating mood / hardcore badge on top-right edge */}
        {mood === 'hint' ? (
          <span className={styles.hintBulbBadge} aria-hidden="true">
            <svg viewBox="0 0 28 28" width="24" height="24">
              <g stroke="#fbbf24" strokeWidth="2.2" strokeLinecap="round">
                <line x1="14" y1="1.5" x2="14" y2="4.5" />
                <line x1="4.5" y1="6.5" x2="6.8" y2="8.4" />
                <line x1="23.5" y1="6.5" x2="21.2" y2="8.4" />
                <line x1="2" y1="14" x2="4.8" y2="14" />
                <line x1="26" y1="14" x2="23.2" y2="14" />
              </g>
              <path
                d="M 14 6.5 C 9.8 6.5 7 9.4 7 13.2 C 7 15.6 8.5 17.5 10.2 19 L 10.6 21.5 L 17.4 21.5 L 17.8 19 C 19.5 17.5 21 15.6 21 13.2 C 21 9.4 18.2 6.5 14 6.5 Z"
                fill="#fde047"
                stroke="#b45309"
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
              <rect x="11" y="21.5" width="6" height="3" rx="1.2" fill="#94a3b8" stroke="#475569" strokeWidth="1" />
              <path
                d="M 11.4 12.2 Q 14 9.8 16.6 12.2"
                fill="none"
                stroke="#fffbeb"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
          </span>
        ) : mood === 'happy' ? (
          <span className={styles.sparkleBadge} aria-hidden="true">
            ✨
          </span>
        ) : mood === 'dizzy' ? (
          <span className={styles.dizzyBadge} aria-hidden="true">
            💫
          </span>
        ) : mood === 'curious' ? (
          <span className={styles.curiousBadge} aria-hidden="true">
            ?
          </span>
        ) : isHardcore ? (
          <span className={styles.hardcoreBadge} aria-hidden="true">
            🔥
          </span>
        ) : null}
      </div>

      {hasSpeech ? (
        <div
          className={[styles.bubble, toneClass].filter(Boolean).join(' ')}
          role="status"
          aria-live="polite"
        >
          <span className={styles.bubbleTail} aria-hidden="true" />
          <p className={styles.bubbleText}>{speechText}</p>
          {onDismissSpeech ? (
            <button
              type="button"
              className={styles.bubbleCloseBtn}
              onClick={onDismissSpeech}
              aria-label="Fechar mensagem do gatinho"
              title="Fechar"
            >
              ✕
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
