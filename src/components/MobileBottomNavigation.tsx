import type { NavTab } from '../engine/types';
import type { NavigationItem } from '../navigation/registry';
import { Menu } from 'lucide-react';

interface MobileBottomNavigationProps {
  items: readonly NavigationItem[];
  activeTab: NavTab;
  menuOpen: boolean;
  onNavigate: (tab: NavTab) => void;
  onOpenMenu: () => void;
}

export function MobileBottomNavigation({
  items,
  activeTab,
  menuOpen,
  onNavigate,
  onOpenMenu,
}: MobileBottomNavigationProps) {
  return (
    <nav aria-label="Mobile quick navigation" className="bv-mobile-bottom-nav lg:hidden">
      <div className="bv-mobile-bottom-nav-inner">
        {items.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={active ? 'page' : undefined}
              aria-label={item.label}
              onClick={() => onNavigate(item.id)}
              className={'bv-mobile-tab' + (active ? ' is-active' : '')}
            >
              <span className="bv-mobile-tab-icon">
                <Icon aria-hidden="true" />
              </span>
              <span className="bv-mobile-tab-label">{item.shortLabel}</span>
            </button>
          );
        })}
        <button
          type="button"
          aria-expanded={menuOpen}
          aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          onClick={onOpenMenu}
          className={'bv-mobile-tab bv-mobile-more' + (menuOpen ? ' is-active' : '')}
        >
          <span className="bv-mobile-tab-icon">
            <Menu aria-hidden="true" />
          </span>
          <span className="bv-mobile-tab-label">More</span>
        </button>
      </div>
    </nav>
  );
}
