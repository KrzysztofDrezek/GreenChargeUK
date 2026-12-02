
import { NavLink } from 'react-router-dom';

import {
  LayoutDashboard,
  MapPin,
  Zap,
  CalendarDays,
  Menu,
} from 'lucide-react';

import type { LucideIcon } from 'lucide-react';

import { useAppTranslation } from '../../i18n/useAppTranslation';

interface MobileNavigationProps {
  onMenuOpen: () => void;
  isMenuOpen: boolean;
}

interface MobileNavigationItem {
  path: string;
  label: string;
  accessibleLabel: string;
  icon: LucideIcon;
}

const navigationItems:
  readonly MobileNavigationItem[] = [
    {
      path: '/',
      label: 'Home',
      accessibleLabel: 'Dashboard',
      icon: LayoutDashboard,
    },
    {
      path: '/chargers',
      label: 'Chargers',
      accessibleLabel: 'Find Chargers',
      icon: MapPin,
    },
    {
      path: '/smart-charging',
      label: 'Smart',
      accessibleLabel: 'Smart Charging',
      icon: Zap,
    },
    {
      path: '/reservations',
      label: 'Bookings',
      accessibleLabel: 'My reservations',
      icon: CalendarDays,
    },
  ];

export function MobileNavigation({
  onMenuOpen,
  isMenuOpen,
}: MobileNavigationProps) {
  const t = useAppTranslation();

  return (
    <nav
      className="mobile-navigation"
      aria-label={t('Mobile navigation')}
    >
      <ul className="mobile-navigation-list">
        {navigationItems.map((item) => {
          const Icon = item.icon;

          return (
            <li
              key={item.path}
              className="mobile-navigation-item"
            >
              <NavLink
                to={item.path}
                end={item.path === '/'}
                className="mobile-nav-link"
                aria-label={t(item.accessibleLabel)}
              >
                <span
                  className="mobile-nav-icon"
                  aria-hidden="true"
                >
                  <Icon
                    size={23}
                    strokeWidth={1.9}
                  />
                </span>

                <span className="mobile-nav-label">
                  {t(item.label)}
                </span>
              </NavLink>
            </li>
          );
        })}

        {/* ADDITIONAL NAVIGATION */}

        <li className="mobile-navigation-item">
          <button
            type="button"
            className="mobile-nav-link mobile-nav-more"
            aria-label={t('Open more navigation options')}
            aria-controls="mobile-sidebar-dialog"
            aria-expanded={isMenuOpen}
            onClick={onMenuOpen}
          >
            <span
              className="mobile-nav-icon"
              aria-hidden="true"
            >
              <Menu
                size={23}
                strokeWidth={1.9}
              />
            </span>

            <span className="mobile-nav-label">
              {t('More')}
            </span>
          </button>
        </li>
      </ul>
    </nav>
  );
}
