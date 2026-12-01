import { TranslatedText as GreenChargeTranslatedText } from '../../i18n/TranslatedText';

import { NavLink } from 'react-router-dom';

import {
  LayoutDashboard,
  MapPin,
  Route,
  Zap,
  CalendarDays,
  ChartNoAxesCombined,
  Settings,
  Leaf,
  X,
} from 'lucide-react';

import type { LucideIcon } from 'lucide-react';

import { useSettings } from '../../hooks/useSettings';

// ============================================
// NAVIGATION TYPES
// ============================================

interface NavigationItem {
  path: string;
  label: string;
  icon: LucideIcon;
}

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

// ============================================
// NAVIGATION ITEMS
// ============================================

const navigationItems: readonly NavigationItem[] = [
  {
    path: '/',
    label: 'Dashboard',
    icon: LayoutDashboard,
  },
  {
    path: '/chargers',
    label: 'Find Chargers',
    icon: MapPin,
  },
  {
    path: '/journey-planner',
    label: 'Journey Planner',
    icon: Route,
  },
  {
    path: '/smart-charging',
    label: 'Smart Charging',
    icon: Zap,
  },
  {
    path: '/reservations',
    label: 'Reservations',
    icon: CalendarDays,
  },
  {
    path: '/energy',
    label: 'Energy & Emissions',
    icon: ChartNoAxesCombined,
  },
];

// ============================================
// SIDEBAR COMPONENT
// ============================================

export function Sidebar({
  isOpen,
  onClose,
}: SidebarProps) {
  const {
    resolvedTheme,
    settings,
  } = useSettings();

  const simplified =
    settings.accessibility.simplifiedInterface;

  return (
    <aside
      className="app-sidebar"
      data-open={isOpen}
      aria-label="Application sidebar"
    >
      {/* BRAND */}

      <div className="sidebar-brand">
        <NavLink
          to="/"
          className="brand-link"
          aria-label="GreenChargeUK home"
          onClick={onClose}
        >
          <span
            className="brand-symbol"
            aria-hidden="true"
          >
            <Leaf size={36} />

            <Zap
              size={20}
              className="brand-symbol-zap"
              fill="currentColor"
            />
          </span>

          <span className="brand-wordmark">
            GreenCharge
            <span className="text-brand"><GreenChargeTranslatedText text={"UK"} fallback={"UK"} /></span>
          </span>
        </NavLink>

        {isOpen && (
          <button
            type="button"
            className="app-icon-button sidebar-close"
            aria-label="Close navigation"
            onClick={onClose}
          >
            <X
              size={24}
              aria-hidden="true"
            />
          </button>
        )}
      </div>

      {!simplified && (
        <p className="sidebar-tagline decorative-element"><GreenChargeTranslatedText text={"Charge smarter. Drive greener."} fallback={"Charge smarter. Drive greener."} /></p>
      )}

      {/* MAIN NAVIGATION */}

      <nav
        className="sidebar-navigation"
        aria-label="Main navigation"
      >
        <ul className="sidebar-navigation-list">
          {navigationItems.map((item) => {
            const Icon = item.icon;

            return (
              <li key={item.path}>
                <NavLink
                  to={item.path}
                  end={item.path === '/'}
                  className="app-nav-link"
                  onClick={onClose}
                >
                  <Icon
                    size={22}
                    strokeWidth={1.9}
                    aria-hidden="true"
                    className="shrink-0"
                  />

                  <span>{item.label}</span>
                </NavLink>
              </li>
            );
          })}
        </ul>

        <div
          className="sidebar-divider"
          aria-hidden="true"
        />

        {/* SETTINGS */}

        <ul className="sidebar-navigation-list">
          <li>
            <NavLink
              to="/settings"
              className="app-nav-link"
              onClick={onClose}
            >
              <Settings
                size={22}
                strokeWidth={1.9}
                aria-hidden="true"
                className="shrink-0"
              />

              <span><GreenChargeTranslatedText text={"Settings"} fallback={"Settings"} /></span>
            </NavLink>
          </li>
        </ul>
      </nav>

      {/* DECORATIVE BOTTOM SECTION */}

      {!simplified && (
        <div
          className="sidebar-footer decorative-element"
          aria-hidden="true"
        >
          <div
            className="sidebar-illustration"
            data-illustration-theme={resolvedTheme}
          >
            <Leaf
              size={64}
              strokeWidth={1.2}
              className="sidebar-footer-leaf"
            />
          </div>

          <p className="sidebar-footer-title"><GreenChargeTranslatedText text={"Clean energy"} fallback={"Clean energy"} /><br /><GreenChargeTranslatedText text={"for a greener UK"} fallback={"for a greener UK"} /></p>

          <div className="sidebar-footer-line" />
        </div>
      )}
    </aside>
  );
}
