'use client';

import { RobotHead } from 'robot-heads';
import type { AgentPersona } from '../useAtlasVoice';
import { agentRobotProps, AGENT_ROBOT } from '../agents/agentIdentity';
import styles from './Onboarding.module.css';

const NAMES: Record<AgentPersona, string> = { atlas: 'Atlas', atenea: 'Atenea' };

/**
 * Atlas y Atenea juntos. El que habla (`speaker`) va al frente y más grande;
 * sin `speaker` aparecen los dos al mismo tamaño.
 */
export default function AgentDuo({
  speaker,
  size = 46,
}: {
  speaker?: AgentPersona;
  size?: number;
}) {
  const order: AgentPersona[] =
    speaker === 'atenea' ? ['atlas', 'atenea'] : ['atenea', 'atlas'];

  return (
    <div className={styles.duo} aria-hidden>
      {order.map((p) => {
        const isSpeaker = !speaker || p === speaker;
        const px = isSpeaker ? size : Math.round(size * 0.78);
        return (
          <span
            key={p}
            className={`${styles.duoHead} ${isSpeaker ? styles.duoSpeaker : styles.duoListener}`}
            style={{ '--fg-duo-ring': AGENT_ROBOT[p].screenColor } as React.CSSProperties}
            title={NAMES[p]}
          >
            <RobotHead
              {...agentRobotProps(p)}
              state={isSpeaker ? 'speaking' : AGENT_ROBOT[p].state}
              size={px}
            />
          </span>
        );
      })}
    </div>
  );
}

export const agentName = (p: AgentPersona) => NAMES[p];
