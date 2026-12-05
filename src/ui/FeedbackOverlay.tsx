import type { LevelResult } from '../types';
import styles from './FeedbackOverlay.module.css';

export interface FeedbackOverlayProps {
  result: LevelResult | null;
  errorMessage: string | null;
  activeHint: string | null;
  hasNextLevel: boolean;
  onRetry: () => void;
  onNextLevel: () => void;
  onDismissHint: () => void;
}

export function FeedbackOverlay({
  result,
  errorMessage,
  activeHint,
  hasNextLevel,
  onRetry,
  onNextLevel,
  onDismissHint,
}: FeedbackOverlayProps) {
  if (result?.passed) {
    const isThreeStars = result.stars === 3;
    return (
      <div className={styles.backdrop} role="dialog" aria-modal="true" aria-label="Fase concluída">
        <div className={styles.victoryCard}>
          <div className={styles.starsRow} aria-label={`${result.stars} de 3 estrelas`}>
            {[1, 2, 3].map((index) => (
              <span
                key={index}
                className={index <= result.stars ? styles.starFilled : styles.starEmpty}
              >
                ★
              </span>
            ))}
          </div>

          <h2 className={styles.victoryTitle}>
            {!hasNextLevel
              ? '🏆 Parabéns, Mestre da Grade!'
              : isThreeStars
                ? 'Miau! Perfeito!'
                : 'Muito bem! Fase concluída!'}
          </h2>

          <p className={styles.victoryText}>
            {!hasNextLevel
              ? 'Você concluiu todas as missões do Grupo 1 (Blocos A–F)! Explore o Mapa de Missões para conquistar 3 estrelas em todas.'
              : isThreeStars
                ? 'Você guiou o gatinho usando o número ideal de blocos!'
                : `O gatinho chegou na caminha! Tente usar até ${result.idealBlockCount} blocos para conquistar 3 estrelas.`}
          </p>

          <div className={styles.statsPill}>
            Blocos usados: {result.blocksUsed} / Meta: {result.idealBlockCount}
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
                Próxima Fase ▶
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
        <button
          id="btn-toast-retry"
          type="button"
          className={styles.toastBtn}
          onClick={onRetry}
        >
          Tentar de Novo
        </button>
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
