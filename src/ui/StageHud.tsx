import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { CarriedItemInfo, ExecutionStatus, ItemColor, MovementMode } from '../types';
import styles from './StageHud.module.css';

export interface StageHudProps {
  status: ExecutionStatus;
  movementMode?: MovementMode;
  catYawDeg?: number;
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

function getCardinalSuffix(deg: number): string {
  const normalized = ((Math.round(deg) % 360) + 360) % 360;
  if (normalized === 0) return 'N';
  if (normalized === 45) return 'NE';
  if (normalized === 90) return 'L';
  if (normalized === 135) return 'SE';
  if (normalized === 180) return 'S';
  if (normalized === 225) return 'SO';
  if (normalized === 270) return 'O';
  if (normalized === 315) return 'NO';
  return '';
}

export function StageHud({
  status,
  movementMode = 'grid',
  catYawDeg = 0,
  collectedCount,
  totalCollectibles,
  deliveredCount,
  totalDropZones,
  carriedItem,
  turnCount,
  hasGuardDogs,
}: StageHudProps) {
  const [collectPopTick, setCollectPopTick] = useState(0);
  const [deliverPopTick, setDeliverPopTick] = useState(0);
  const prevCollectedRef = useRef(collectedCount);
  const prevDeliveredRef = useRef(deliveredCount);

  useEffect(() => {
    if (collectedCount !== prevCollectedRef.current) {
      if (collectedCount > 0) {
        setCollectPopTick((tick) => tick + 1);
      }
      prevCollectedRef.current = collectedCount;
    }
  }, [collectedCount]);

  useEffect(() => {
    if (deliveredCount !== prevDeliveredRef.current) {
      if (deliveredCount > 0) {
        setDeliverPopTick((tick) => tick + 1);
      }
      prevDeliveredRef.current = deliveredCount;
    }
  }, [deliveredCount]);

  const isFree360 = movementMode === 'free360';
  const showItems = totalCollectibles > 0 && totalDropZones === 0;
  const showCollectibleSlots = showItems && totalCollectibles <= 5;
  const showDeliveries = totalDropZones > 0;
  const showStatus = status === 'RUNNING' || status === 'STEP_PAUSED';

  if (!isFree360 && !showItems && !showDeliveries && !hasGuardDogs && !showStatus) {
    return null;
  }

  const carriedColor = carriedItem?.color ? COLOR_LABELS_PT[carriedItem.color] : null;
  const displayDeg = ((Math.round(catYawDeg) % 360) + 360) % 360;
  const cardinal = getCardinalSuffix(displayDeg);
  const allCollected = totalCollectibles > 0 && collectedCount >= totalCollectibles;
  const allDelivered = totalDropZones > 0 && deliveredCount >= totalDropZones;
  const itemIcon = isFree360 ? '⭐' : '🐟';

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

      {isFree360 ? (
        <div
          className={`${styles.pill} ${styles.pillCompass}`}
          title="Direção atual do gatinho em graus (0° = Norte, 90° = Leste, 180° = Sul, 270° = Oeste)"
          aria-label={`Ângulo atual: ${displayDeg} graus${cardinal ? ` (${cardinal})` : ''}`}
        >
          <svg
            className={styles.compassSvg}
            width="46"
            height="46"
            viewBox="0 0 46 46"
            aria-hidden="true"
          >
            {/* Anel azul-turquesa externo e mostrador */}
            <circle className={styles.compassDial} cx="23" cy="23" r="20.5" />
            <circle className={styles.compassInnerRing} cx="23" cy="23" r="16.5" />

            {/* Marcações diagonais (45°, 135°, 225°, 315°) */}
            <line className={styles.compassTick} x1="35" y1="11" x2="33" y2="13" />
            <line className={styles.compassTick} x1="35" y1="35" x2="33" y2="33" />
            <line className={styles.compassTick} x1="11" y1="35" x2="13" y2="33" />
            <line className={styles.compassTick} x1="11" y1="11" x2="13" y2="13" />

            {/* Pontos cardeais N / L / S / O */}
            <text className={`${styles.compassLabel} ${styles.compassLabelNorth}`} x="23" y="10.2">
              N
            </text>
            <text className={styles.compassLabel} x="36.2" y="25.2">
              L
            </text>
            <text className={styles.compassLabel} x="23" y="40">
              S
            </text>
            <text className={styles.compassLabel} x="9.8" y="25.2">
              O
            </text>

            {/* Agulha vermelha/dourada rotacionada suavemente com catYawDeg */}
            <g transform="translate(23 23)">
              <g
                className={styles.compassNeedle}
                style={{ transform: `rotate(${catYawDeg}deg)` }}
              >
                <polygon
                  points="0,-12.5 3.3,0 -3.3,0"
                  fill="#ef4444"
                  stroke="#991b1b"
                  strokeWidth="0.6"
                  strokeLinejoin="round"
                />
                <polygon
                  points="0,11.5 3.1,0 -3.1,0"
                  fill="#fbbf24"
                  stroke="#b45309"
                  strokeWidth="0.6"
                  strokeLinejoin="round"
                />
                <circle cx="0" cy="0" r="2.6" fill="#ffffff" stroke="#0891b2" strokeWidth="1.2" />
              </g>
            </g>
          </svg>

          <div className={styles.compassReadout}>
            <span className={styles.compassAngleValue}>{displayDeg}°</span>
            {cardinal ? <span className={styles.compassCardinal}>{cardinal}</span> : null}
          </div>
        </div>
      ) : null}

      {showItems ? (
        showCollectibleSlots ? (
          <div
            className={`${styles.pill} ${styles.pillCollect} ${styles.pillSlots} ${
              allCollected ? styles.pillComplete : ''
            }`}
            title="Itens coletados na missão"
            aria-label={`${collectedCount} de ${totalCollectibles} itens coletados`}
          >
            <div className={styles.slotTrack} aria-hidden="true">
              {Array.from({ length: totalCollectibles }, (_, idx) => {
                const isLit = idx < collectedCount;
                const isFreshlyLit = isLit && idx === collectedCount - 1 && collectPopTick > 0;
                return (
                  <span
                    key={isFreshlyLit ? `slot-${idx}-${collectPopTick}` : `slot-${idx}`}
                    className={`${styles.collectSlot} ${isLit ? styles.collectSlotLit : ''} ${
                      isFreshlyLit ? styles.collectSlotPop : ''
                    }`}
                  >
                    <span className={styles.collectSlotIcon}>{itemIcon}</span>
                  </span>
                );
              })}
            </div>
            <span className={styles.slotSummary}>
              {collectedCount}/{totalCollectibles}
            </span>
          </div>
        ) : (
          <span
            key={collectPopTick > 0 ? `items-${collectPopTick}` : 'items'}
            className={`${styles.pill} ${styles.pillCollect} ${
              allCollected ? styles.pillComplete : ''
            } ${collectPopTick > 0 ? styles.pillPop : ''}`}
            title="Itens coletados na missão"
          >
            <span aria-hidden="true">{itemIcon}</span>
            <span className={styles.counterValue}>
              {collectedCount} / {totalCollectibles}
            </span>
          </span>
        )
      ) : null}

      {showDeliveries ? (
        <>
          <span
            key={deliverPopTick > 0 ? `deliveries-${deliverPopTick}` : 'deliveries'}
            className={`${styles.pill} ${styles.pillCollect} ${
              allDelivered ? styles.pillComplete : ''
            } ${deliverPopTick > 0 ? styles.pillPop : ''}`}
            title="Entregas realizadas nos cestos"
          >
            <span aria-hidden="true">🧺</span>
            <span className={styles.counterValue}>
              {deliveredCount} / {totalDropZones}
            </span>
          </span>
          <span
            className={`${styles.pill} ${styles.pillBag} ${
              carriedItem ? styles.pillBagCarrying : ''
            }`}
            style={
              carriedColor
                ? ({ '--yarn-color': carriedColor.dot } as CSSProperties)
                : undefined
            }
            title="Item atual na mochila do gatinho"
          >
            <span className={styles.bagEmoji} aria-hidden="true">
              🎒
            </span>
            {carriedItem ? (
              <span className={styles.carriedRow}>
                {carriedColor ? (
                  <span
                    className={styles.yarnOrb}
                    style={{ backgroundColor: carriedColor.dot }}
                    aria-hidden="true"
                  />
                ) : null}
                <span className={styles.carriedLabel}>
                  Novelo {carriedColor ? carriedColor.label : ''}
                </span>
              </span>
            ) : (
              <span className={styles.muted}>Vazia</span>
            )}
          </span>
        </>
      ) : null}

      {hasGuardDogs ? (
        <span
          className={`${styles.pill} ${styles.pillTurns}`}
          title="Turnos percorridos (cães avançam 1 passo por turno)"
        >
          <span aria-hidden="true">⏱</span>
          <span className={styles.counterValue}>Turno {turnCount}</span>
        </span>
      ) : null}
    </div>
  );
}
