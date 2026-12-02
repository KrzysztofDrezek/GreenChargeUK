import { useAppTranslation as useGreenChargeTranslation } from '../../i18n/useAppTranslation';
import { TranslatedText as GreenChargeTranslatedText } from '../../i18n/TranslatedText';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

import { Outlet } from 'react-router-dom';

import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { MobileNavigation } from './MobileNavigation';

import {
  AccessibilityPanel,
} from '../accessibility/AccessibilityPanel';

// ============================================
// GREENCHARGE UK
// Application Layout
// ============================================

export function AppLayout() {
  const greenChargeT = useGreenChargeTranslation();

  const [isMenuOpen, setIsMenuOpen] =
    useState(false);

  const [
    isAccessibilityOpen,
    setIsAccessibilityOpen,
  ] = useState(false);

  const menuDialogRef =
    useRef<HTMLDialogElement>(null);

  // ==========================================
  // MOBILE MENU CONTROLS
  // ==========================================

  const openMenu = useCallback(() => {
    setIsMenuOpen(true);
  }, []);

  const closeMenu = useCallback(() => {
    setIsMenuOpen(false);
  }, []);

  // ==========================================
  // ACCESSIBILITY PANEL CONTROLS
  // ==========================================

  const openAccessibility = useCallback(() => {
    setIsAccessibilityOpen(true);
  }, []);

  const closeAccessibility = useCallback(() => {
    setIsAccessibilityOpen(false);
  }, []);

  // ==========================================
  // MOBILE DIALOG MANAGEMENT
  // ==========================================

  useEffect(() => {
    const dialog = menuDialogRef.current;

    if (!dialog) {
      return;
    }

    if (isMenuOpen && !dialog.open) {
      dialog.showModal();
    }

    if (!isMenuOpen && dialog.open) {
      dialog.close();
    }
  }, [isMenuOpen]);

  // ==========================================
  // RESPONSIVE MENU MANAGEMENT
  // ==========================================

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') {
      return;
    }

    const desktopMedia =
      window.matchMedia('(min-width: 1024px)');

    function handleViewportChange(
      event: MediaQueryListEvent,
    ): void {
      if (event.matches) {
        closeMenu();
      }
    }

    desktopMedia.addEventListener(
      'change',
      handleViewportChange,
    );

    return () => {
      desktopMedia.removeEventListener(
        'change',
        handleViewportChange,
      );
    };
  }, [closeMenu]);

  // ==========================================
  // APPLICATION LAYOUT
  // ==========================================

  return (
    <>
      <a
        href="#main-content"
        className="skip-link"
      ><GreenChargeTranslatedText text={"Skip to main content"} fallback={"Skip to main content"} /></a>

      <div className="app-layout">

        {/* DESKTOP SIDEBAR */}

        <div className="desktop-sidebar-container">
          <Sidebar
            isOpen={false}
            onClose={closeMenu}
          />
        </div>

        {/* MAIN APPLICATION AREA */}

        <div className="app-workspace">
          <Header
            onMenuOpen={openMenu}
            onAccessibilityOpen={openAccessibility}
            isMenuOpen={isMenuOpen}
          />

          <main
            id="main-content"
            className="app-main mobile-content"
            tabIndex={-1}
          >
            <div className="app-page-container">
              <Outlet />
            </div>
          </main>

          <MobileNavigation
            onMenuOpen={openMenu}
            isMenuOpen={isMenuOpen}
          />
        </div>
      </div>

      {/* MOBILE SIDEBAR DIALOG */}

      <dialog
        id="mobile-sidebar-dialog"
        ref={menuDialogRef}
        className="mobile-sidebar-dialog"
        aria-label={greenChargeT("Navigation menu")}
        onClose={closeMenu}
        onCancel={(event) => {
          event.preventDefault();
          closeMenu();
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            closeMenu();
          }
        }}
      >
        <Sidebar
          isOpen={isMenuOpen}
          onClose={closeMenu}
        />
      </dialog>

      {/* ACCESSIBILITY SETTINGS */}

      <AccessibilityPanel
        isOpen={isAccessibilityOpen}
        onClose={closeAccessibility}
      />
    </>
  );
}
