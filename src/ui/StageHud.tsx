import type { CarriedItemInfo, ExecutionStatus, ItemColor } from '../types';
import styles from './StageHud.module.css';

export interface StageHudProps {
  status: ExecutionStatus;
  collectedCount: number;
  totalCollectibles: number;
  deliveredCount: number;
  totalDropZones: number;
  carriedItem: CarriedItemInfo | null;
  turnCount: number;
  hasGuardDogs: boolean;
}

const COLOR_LABELS_PT: Record<ItemColor, { label: string; dot: string }> = {
  blue: { label: 'azul', dot: '#339af0' },
  yellow: { label: 'amarelo', dot: '#fcc419' },
  pink: { label: 'rosa', dot: '#ff6b9d' },
  green: { label: 'verde', dot: '#51cf66' },
};

export function StageHud({
  status,
  collectedCount,
  totalCollectibles,
  deliveredCount,
  totalDropZones,
  carriedItem,
  turnCount,
  hasGuardDogs,
}: StageHudProps) {
  const showItems = totalCollectibles > 0 && totalDropZones === 0;
  const showDeliveries = totalDropZones > 0;
  const showStatus = status === 'RUNNING' || status === 'STEP_PAUSED';

  if (!showItems && !showDeliveries && !hasGuardDogs && !showStatus) {
    return null;
  }

  const carriedColor = carriedItem?.color ? COLOR_LABELS_PT[carriedItem.color] : null;

  return (
    <div className={styles.hud} aria-label="Informações da missão no palco 3D">
      {showStatus ? (
        <span
          className={`${styles.pill} ${
            status === 'STEP_PAUSED' ? styles.pillPaused : styles.pillRunning
          }`}
          aria-live="polite"
        >
          <span aria-hidden="true">{status === 'STEP_PAUSED' ? '⏸' : '▶'}</span>
          <span>{status === 'STEP_PAUSED' ? 'Passo pausado' : 'Executando...'}</span>
        </span>
      ) : null}

      {showItems ? (
        <span className={styles.pill} title="Itens coletados na missão">
          <span aria-hidden="true">🐟</span>
          <span>
            {collectedCount} / {totalCollectibles}
          </span>
        </span>
      ) : null}

      {showDeliveries ? (
        <>
          <span className={styles.pill} title="Entregas realizadas nos cestos">
            <span aria-hidden="true">🧺</span>
            <span>
              {deliveredCount} / {totalDropZones}
            </span>
          </span>
          <span className={styles.pill} title="Item atual na mochila do gatinho">
            <span aria-hidden="true">🎒</span>
            {carriedItem ? (
              <span className={styles.carriedRow}>
                {carriedColor ? (
                  <span
                    className={styles.colorDot}
                    style={{ backgroundColor: carriedColor.dot }}
                    aria-hidden="true"
                  />
                ) : null}
                <span>Novelo {carriedColor ? carriedColor.label : ''}</span>
              </span>
            ) : (
              <span className={styles.muted}>Vazia</span>
            )}
          </span>
        </>
      ) : null}

      {hasGuardDogs ? (
        <span className={styles.pill} title="Turnos percorridos (cães avançam 1 passo por turno)">
          <span aria-hidden="true">⏱</span>
          <span>Turno {turnCount}</span>
        </span>
      ) : null}
    </div>
  );
}
