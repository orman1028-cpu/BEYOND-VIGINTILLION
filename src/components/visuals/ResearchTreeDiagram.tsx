import { getResearchNodeProgress, isResearchCompleted } from '../../engine/research';
import type { GameState, ResearchNode } from '../../engine/types';

interface ResearchTreeDiagramProps {
  state: GameState;
  branchName: string;
  nodes: ReadonlyArray<ResearchNode>;
  selectedNodeId?: string | null;
  onSelectNode?: (nodeId: string) => void;
}

export function ResearchTreeDiagram({
  state,
  branchName,
  nodes,
  selectedNodeId,
  onSelectNode,
}: ResearchTreeDiagramProps) {
  if (nodes.length === 0) return null;

  const boxW = 148;
  const boxH = 62;
  const gap = 32;
  const startX = 16;
  const width = Math.max(380, startX * 2 + nodes.length * boxW + (nodes.length - 1) * gap);

  return (
    <div className="min-w-0 max-w-full overflow-x-auto border border-white/[0.08] bg-[#1C1C1E] px-2 py-1.5">
      <svg
        viewBox={`0 0 ${width} 90`}
        className="h-[62px] sm:h-[68px] w-auto min-w-[520px] sm:min-w-0 mx-auto"
        role="img"
        aria-label={`Technology progression graph for ${branchName}`}
      >
        <defs>
          <marker
            id="rd-arrow-gold"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto"
          >
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#D4AF37" />
          </marker>
          <marker
            id="rd-arrow-dim"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="5"
            markerHeight="5"
            orient="auto"
          >
            <path d="M 0 1 L 10 5 L 0 9 z" fill="rgba(255,255,255,0.25)" />
          </marker>
        </defs>

        {nodes.map((node, index) => {
          const x = startX + index * (boxW + gap);
          const y = 16;
          const completed = isResearchCompleted(state, node.id);
          const active = state.research.activeResearch?.nodeId === node.id;
          const isSelected = selectedNodeId === node.id;
          const progress = active ? getResearchNodeProgress(state, node.id) : completed ? 1 : 0;
          const stroke = isSelected
            ? '#E8C875'
            : completed
              ? '#E8C875'
              : active
                ? '#D4AF37'
                : 'rgba(255,255,255,0.16)';

          return (
            <g
              key={node.id}
              role="button"
              tabIndex={0}
              aria-label={`Tier ${node.tier}: ${node.name}`}
              aria-pressed={isSelected}
              onClick={() => onSelectNode?.(node.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectNode?.(node.id);
                }
              }}
              style={{ cursor: onSelectNode ? 'pointer' : 'default' }}
            >
              <rect
                x={x}
                y={y}
                width={boxW}
                height={boxH}
                rx="2"
                fill={isSelected ? '#27272A' : active || completed ? '#101114' : '#000000'}
                stroke={stroke}
                strokeWidth={isSelected ? 2 : active || completed ? 1.5 : 1}
              />
              <text
                x={x + 11}
                y={y + 18}
                fill={completed ? '#E8C875' : active || isSelected ? '#D4AF37' : '#71717A'}
                fontSize="9"
                fontFamily="var(--font-mono)"
              >
                TIER {node.tier} · {completed ? 'DONE' : active ? `${Math.round(progress * 100)}%` : 'LOCKED'}
              </text>
              <text
                x={x + 11}
                y={y + 36}
                fill={completed || active || isSelected ? '#FFFFFF' : '#A1A1AA'}
                fontSize="10.5"
                fontWeight="600"
                fontFamily="var(--font-sans)"
              >
                {node.name.length > 20 ? `${node.name.slice(0, 19)}…` : node.name}
              </text>
              <rect x={x + 11} y={y + 47} width={boxW - 22} height="4" fill="rgba(255,255,255,0.08)" />
              <rect
                x={x + 11}
                y={y + 47}
                width={Math.max(0, Math.round(progress * (boxW - 22)))}
                height="4"
                fill={completed ? '#E8C875' : '#D4AF37'}
              />

              {index < nodes.length - 1 && (
                <line
                  x1={x + boxW + 2}
                  y1={y + boxH / 2}
                  x2={x + boxW + gap - 4}
                  y2={y + boxH / 2}
                  stroke={completed ? '#D4AF37' : 'rgba(255,255,255,0.2)'}
                  strokeWidth="1.5"
                  markerEnd={completed ? 'url(#rd-arrow-gold)' : 'url(#rd-arrow-dim)'}
                />
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
