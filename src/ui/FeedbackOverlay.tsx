import { useEffect, useRef } from 'react';
import type { BlockTypeId, CodingMode, LevelResult } from '../types';
import styles from './FeedbackOverlay.module.css';

const STAR_REVEAL_DELAYS_MS = [0, 220, 440] as const;

const REQUIRED_BLOCK_LABELS: Partial<Record<BlockTypeId, string>> = {
  nao_logico: '🚫 não',
  definir_variavel: 'definir variável',
  mudar_variavel: 'somar na variável',
  ler_variavel: 'ler variável',
  definir_funcao_1: 'função com parâmetro',
  definir_funcao_2: 'função com 2 parâmetros',
  chamar_funcao_1: 'chamar função',
  chamar_funcao_2: 'chamar função',
  chamar_funcao_ret: 'resultado da função',
  retornar_valor: 'retornar',
  andar_passos: 'andar passos',
  passo_lateral_dir: 'passo lateral à direita',
  passo_lateral_esq: 'passo lateral à esquerda',
  virar_direita_graus: 'virar em graus',
  virar_esquerda_graus: 'virar em graus',
  virar_direita_expr: 'virar com ângulo livre',
  sensor_obstaculo_frente: 'obstáculo à frente',
  sensor_tem_item: 'tem item aqui',
  enquanto_nao_meta: 'repita até chegar na caminha',
  definir_rotina: 'definir rotina',
  chamar_rotina: 'chamar rotina',
  repita: 'repita',
  pular: 'pular',
  pegar: 'pegar',
};

function formatRequiredBlocks(blocks: readonly BlockTypeId[]): string {
  const labels = Array.from(new Set(blocks.map((b) => REQUIRED_BLOCK_LABELS[b] ?? b)));
  return labels.join(' e ');
}

export interface FeedbackOverlayProps {
  result: LevelResult | null;
  codingMode?: CodingMode;
  errorMessage: string | null;
  activeHint: string | null;
  hasNextLevel: boolean;
  onRetry: () => void;
  onNextLevel: () => void;
  onDismissHint: () => void;
  onStarReveal?: (starIndex: number) => void;
  onRequestHint?: () => void;
}

export function FeedbackOverlay({
  result,
  codingMode = 'blocks',
  errorMessage,
  activeHint,
  hasNextLevel,
  onRetry,
  onNextLevel,
  onDismissHint,
  onStarReveal,
  onRequestHint,
}: FeedbackOverlayProps) {
  const onStarRevealRef = useRef(onStarReveal);
  onStarRevealRef.current = onStarReveal;

  useEffect(() => {
    if (!result?.passed || result.stars <= 0) return;

    const timers: number[] = [];
    for (let starIndex = 1; starIndex <= result.stars; starIndex += 1) {
      const delayMs = STAR_REVEAL_DELAYS_MS[starIndex - 1] ?? 0;
      const timerId = window.setTimeout(() => {
        onStarRevealRef.current?.(starIndex);
      }, delayMs);
      timers.push(timerId);
    }

    return () => {
      for (const timerId of timers) {
        window.clearTimeout(timerId);
      }
    };
  }, [result]);

  if (result?.passed) {
    const isHardcore = codingMode === 'python_hardcore';
    const unitLabel = isHardcore ? 'linhas' : 'blocos';
    const isThreeStars = result.stars === 3;
    const missingRequired = result.missingRequiredBlocks ?? [];

    const sealIcon = !hasNextLevel
      ? '🏆'
      : isThreeStars
        ? isHardcore
          ? '🔥'
          : '🏆'
        : isHardcore
          ? '🔥'
          : '🐾';

    const sealLabel = !hasNextLevel
      ? isHardcore
        ? 'Mestre Hardcore'
        : 'Jornada Completa!'
      : isThreeStars
        ? isHardcore
          ? 'Selo 🔥 Hardcore 3★'
          : 'Troféu 3★ Perfeito!'
        : isHardcore
          ? 'Selo 🔥 Python'
          : 'Missão Cumprida!';

    const victoryMessage = !hasNextLevel
      ? isHardcore
        ? 'Incrível! Você dominou a jornada em Python puro! Explore o Mapa de Aventura para conquistar 3 medalhas 🔥 em todas.'
        : 'Você concluiu toda a jornada (Grade A–F e Mundo 360°)! Experimente também o 🔥 Modo Hardcore em Python puro.'
      : isThreeStars
        ? isHardcore
          ? 'Medalha 🔥 Hardcore conquistada! Seu código Python guiou o gatinho com maestria!'
          : 'Você guiou o gatinho usando o número ideal de blocos!'
        : 'O gatinho chegou na caminha com segurança! Que tal tentar melhorar ainda mais?';

    const lightningChallengeText = !isThreeStars
      ? missingRequired.length > 0
        ? `Desafio relâmpago: use ${formatRequiredBlocks(missingRequired)} em até ${result.idealBlockCount} ${unitLabel} para 3★!`
        : `Desafio relâmpago: tente com ${result.idealBlockCount} ${unitLabel} para 3★!`
      : null;

    return (
      <div className={styles.backdrop} role="dialog" aria-modal="true" aria-label="Fase concluída">
        <div
          className={[
            styles.victoryCard,
            isThreeStars ? styles.victoryCardPerfect : '',
            isHardcore ? styles.victoryCardHardcore : '',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          {/* Celebratory Hero Stage with rotating golden rays for 3★ */}
          <div className={styles.heroStage}>
            {isThreeStars ? (
              <div className={styles.sunburstWrap} aria-hidden="true">
                <div className={styles.sunburstRays} />
                <div className={styles.sunburstHalo} />
              </div>
            ) : null}

            <div className={styles.sealWrap}>
              <div
                className={[
                  styles.celebrationSeal,
                  isThreeStars ? styles.sealPerfect : styles.sealStandard,
                  isHardcore ? styles.sealHardcore : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                aria-hidden="true"
              >
                <span className={styles.sealEmoji}>{sealIcon}</span>
                {isThreeStars && isHardcore ? (
                  <span className={styles.sealSubBadge}>🏆</span>
                ) : null}
              </div>
              <span
                className={[
                  styles.sealRibbon,
                  isThreeStars ? styles.sealRibbonGold : '',
                  isHardcore ? styles.sealRibbonHardcore : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                {sealLabel}
              </span>
            </div>

            <div className={styles.starsRow} aria-label={`${result.stars} de 3 estrelas`}>
              {[1, 2, 3].map((index) => {
                const earned = index <= result.stars;
                const delayMs = STAR_REVEAL_DELAYS_MS[index - 1] ?? 0;
                return (
                  <span
                    key={`${result.levelId}-${result.stars}-${index}`}
                    className={[
                      earned ? styles.starFilled : styles.starEmpty,
                      index === 2 ? styles.starCenter : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    style={{ animationDelay: `${delayMs}ms` }}
                  >
                    ★
                  </span>
                );
              })}
            </div>
          </div>

          <h2 className={styles.victoryTitle}>
            {!hasNextLevel
              ? isHardcore
                ? '🏆 Mestre Hardcore do Python!'
                : '🏆 Parabéns, Mestre Aventureiro!'
              : isThreeStars
                ? isHardcore
                  ? '🔥 Miau! Perfeito em Python!'
                  : 'Miau! Perfeito!'
                : 'Muito bem! Fase concluída!'}
          </h2>

          <p className={styles.victoryText}>{victoryMessage}</p>

          {lightningChallengeText ? (
            <div className={styles.challengeCallout}>
              <span className={styles.challengeIcon} aria-hidden="true">
                ⚡
              </span>
              <span>{lightningChallengeText}</span>
            </div>
          ) : null}

          <div className={styles.statsPill}>
            {isHardcore ? 'Linhas usadas' : 'Blocos usados'}: {result.blocksUsed} / Meta:{' '}
            {result.idealBlockCount}
          </div>

          <div className={styles.victoryActions}>
            <button
              id="btn-victory-retry"
              type="button"
              className={styles.btnSecondary}
              onClick={onRetry}
            >
              Jogar de Novo
            </button>
            {hasNextLevel ? (
              <button
                id="btn-victory-next"
                type="button"
                className={styles.btnPrimary}
                onClick={onNextLevel}
              >
                <span className={styles.btnPrimaryLabel}>Próxima Fase ▶</span>
              </button>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  const failureText =
    errorMessage ?? (result && !result.passed ? result.failureReason ?? null : null);

  if (failureText) {
    return (
      <div className={styles.toast} role="status" aria-live="polite">
        <div className={styles.toastContent}>
          <span className={styles.toastIcon} aria-hidden="true">
            😿
          </span>
          <p className={styles.toastText}>{failureText}</p>
        </div>
        <div className={styles.toastActions}>
          {onRequestHint ? (
            <button
              id="btn-toast-hint"
              type="button"
              className={styles.toastHintBtn}
              onClick={onRequestHint}
            >
              💡 Pedir dica
            </button>
          ) : null}
          <button
            id="btn-toast-retry"
            type="button"
            className={styles.toastBtn}
            onClick={onRetry}
          >
            Tentar de Novo
          </button>
        </div>
      </div>
    );
  }

  if (activeHint) {
    return (
      <div className={`${styles.toast} ${styles.toastHint}`} role="status" aria-live="polite">
        <div className={styles.toastContent}>
          <span className={styles.toastIcon} aria-hidden="true">
            💡
          </span>
          <p className={styles.toastText}>{activeHint}</p>
        </div>
        <button
          id="btn-hint-dismiss"
          type="button"
          className={styles.toastBtn}
          onClick={onDismissHint}
        >
          Entendi!
        </button>
      </div>
    );
  }

  return null;
}
