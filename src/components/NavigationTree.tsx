import { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FlaskConical,
  Layers,
  Lock,
  Sparkles,
} from 'lucide-react';
import type { NavTab, ResearchBranchId, SectorId } from '../engine/types';
import { getNavigationItem, NAVIGATION_GROUPS, NAVIGATION_ITEMS, type NavigationItem } from '../navigation/registry';

interface NavigationTreeProps {
  activeTab: NavTab;
  items?: readonly NavigationItem[];
  activeSector: SectorId;
  activeResearchBranch: ResearchBranchId;
  sectorUnlocked?: Partial<Record<SectorId, boolean>>;
  newlyUnlockedSectors?: ReadonlySet<SectorId>;
  collapsed?: boolean;
  tourTarget?: boolean;
  onNavigate: (tab: NavTab) => void;
  onSelectSector: (sectorId: SectorId) => void;
  onSelectResearchBranch: (branchId: ResearchBranchId) => void;
}

export function NavigationTree({
  activeTab,
  items = NAVIGATION_ITEMS,
  activeSector,
  activeResearchBranch,
  sectorUnlocked = {},
  newlyUnlockedSectors,
  collapsed = false,
  tourTarget = false,
  onNavigate,
  onSelectSector,
  onSelectResearchBranch,
}: NavigationTreeProps) {
  const activeItem = getNavigationItem(activeTab);
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(
    () => new Set([activeItem.groupId])
  );
  const [expandedItems, setExpandedItems] = useState<Set<string>>(
    () => new Set(activeItem.children?.length ? [activeItem.id] : [])
  );

  useEffect(() => {
    setExpandedGroups((current) => new Set([...current, activeItem.groupId]));
    if (activeItem.children?.length) {
      setExpandedItems((current) => new Set([...current, activeItem.id]));
    }
  }, [activeItem.groupId, activeItem.id, activeItem.children]);

  const toggleGroup = (groupId: string) => {
    setExpandedGroups((current) => {
      const next = new Set(current);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  };

  const toggleItem = (itemId: string) => {
    setExpandedItems((current) => {
      const next = new Set(current);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return next;
    });
  };

  if (collapsed) {
    return (
      <nav
        {...(tourTarget ? { 'data-tour-target': 'main-nav' } : {})}
        aria-label="Main navigation"
        className="bv-navigation-tree bv-navigation-rail flex min-h-0 flex-1 flex-col overflow-y-auto"
      >
        {NAVIGATION_GROUPS.map((group) => {
          const groupItems = items.filter((item) => item.groupId === group.id);
          if (!groupItems.length) return null;
          return (
            <div key={group.id} className="bv-nav-rail-group">
              {groupItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    title={item.label}
                    aria-label={item.label}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => onNavigate(item.id)}
                    className={'bv-nav-rail-item' + (active ? ' is-active' : '')}
                  >
                    <Icon className="bv-nav-item-icon" aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          );
        })}
      </nav>
    );
  }

  return (
    <nav
      {...(tourTarget ? { 'data-tour-target': 'main-nav' } : {})}
      aria-label="Main navigation"
      className="bv-navigation-tree bv-navigation-full min-h-0 flex-1 overflow-y-auto overscroll-contain touch-pan-y"
    >
      {NAVIGATION_GROUPS.map((group) => {
        const GroupIcon = group.icon;
        const groupItems = items.filter((item) => item.groupId === group.id);
        if (!groupItems.length) return null;
        const groupExpanded = expandedGroups.has(group.id);
        const groupContainsActive = groupItems.some((item) => item.id === activeTab);

        return (
          <section key={group.id} className="bv-nav-group" aria-label={group.label}>
            <button
              type="button"
              aria-expanded={groupExpanded}
              aria-controls={'bv-nav-group-' + group.id}
              onClick={() => toggleGroup(group.id)}
              className={'bv-nav-group-toggle' + (groupContainsActive ? ' has-active' : '')}
            >
              <GroupIcon className="bv-nav-group-icon" aria-hidden="true" />
              <span className="bv-nav-group-label">{group.label}</span>
              {groupExpanded
                ? <ChevronDown className="bv-nav-chevron" aria-hidden="true" />
                : <ChevronRight className="bv-nav-chevron" aria-hidden="true" />}
            </button>

            {groupExpanded && (
              <div id={'bv-nav-group-' + group.id} className="bv-nav-group-items">
                {groupItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  const hasChildren = Boolean(item.children?.length);
                  const childrenExpanded = expandedItems.has(item.id);
                  const childrenId = 'bv-nav-children-' + item.id;

                  return (
                    <div key={item.id} className="bv-nav-entry-wrap">
                      <div className="bv-nav-entry-row">
                        <button
                          type="button"
                          title={item.description}
                          aria-current={active ? 'page' : undefined}
                          onClick={() => onNavigate(item.id)}
                          className={'bv-nav-entry' + (active ? ' is-active' : '')}
                        >
                          <span className="bv-nav-entry-icon">
                            <Icon className="bv-nav-item-icon" aria-hidden="true" />
                          </span>
                          <span className="bv-nav-entry-label">{item.label}</span>
                        </button>

                        {hasChildren && (
                          <button
                            type="button"
                            aria-label={(childrenExpanded ? 'Collapse ' : 'Expand ') + item.label}
                            aria-expanded={childrenExpanded}
                            aria-controls={childrenId}
                            onClick={() => toggleItem(item.id)}
                            className="bv-nav-entry-expand"
                          >
                            {childrenExpanded
                              ? <ChevronDown className="bv-nav-chevron" aria-hidden="true" />
                              : <ChevronRight className="bv-nav-chevron" aria-hidden="true" />}
                          </button>
                        )}
                      </div>

                      {hasChildren && childrenExpanded && (
                        <div id={childrenId} className="bv-nav-children">
                          {item.children?.map((child) => {
                            const selected = child.kind === 'sector'
                              ? activeTab === 'empire' && activeSector === child.id
                              : activeTab === 'research' && activeResearchBranch === child.id;
                            const locked = child.kind === 'sector' && sectorUnlocked[child.id] === false;
                            const isNew = child.kind === 'sector' && !locked && Boolean(newlyUnlockedSectors?.has(child.id));
                            const ChildIcon = child.kind === 'sector' ? Layers : FlaskConical;
                            const StatusIcon = locked ? Lock : isNew ? Sparkles : ChildIcon;

                            return (
                              <button
                                key={child.kind + '-' + child.id}
                                type="button"
                                aria-current={selected ? 'page' : undefined}
                                aria-label={locked ? child.label + ', locked' : isNew ? child.label + ', newly unlocked' : child.label}
                                onClick={() => {
                                  if (child.kind === 'sector') onSelectSector(child.id);
                                  else onSelectResearchBranch(child.id);
                                }}
                                className={'bv-nav-child' + (selected ? ' is-active' : '') + (locked ? ' is-locked' : '') + (isNew ? ' is-new' : '')}
                              >
                                <StatusIcon className="bv-nav-child-icon" aria-hidden="true" />
                                <span className="bv-nav-child-label">{child.label}</span>
                                {locked && <span className="bv-nav-child-meta">Locked</span>}
                                {isNew && <span className="bv-nav-child-meta is-new">NEW</span>}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}
    </nav>
  );
}
