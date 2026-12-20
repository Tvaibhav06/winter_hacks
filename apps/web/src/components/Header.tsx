/**
 * Blanket Run - Header Component
 * Navigation header for the volunteer MVP workflow.
 */

import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Badge, Button } from '@aws-amplify/ui-react';
import { useAuth } from '../contexts/AuthContext';

const NAV_ITEMS = [
  { name: 'Home', path: '/home' },
  { name: 'Inventory', path: '/inventory' },
  { name: 'Needs', path: '/needs' },
  { name: 'Claims', path: '/claims' },
  { name: 'New Claim', path: '/claim' },
];

export default function Header() {
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated, user, profile, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);

  if (!isAuthenticated || !user) return null;

  const role = profile?.role;

  const handleSignOut = async () => {
    await logout();
    navigate('/signin', { replace: true });
  };

  const displayIdentity = profile?.name || profile?.email || user.email || user.username;

  return (
    <header className="bg-white border-b border-gray-200 sticky top-0 z-10">
      <div className="container mx-auto px-4">
        <div className="flex justify-between items-center h-16">
          <Link to="/home" className="text-xl font-bold text-primary-600">
            Blanket Run
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex gap-6" aria-label="Primary Navigation">
            {NAV_ITEMS.map((item) => (
              <Link
                key={item.path}
                to={item.path}
                className={`text-sm font-medium transition-colors ${location.pathname === item.path
                  ? 'text-primary-600'
                  : 'text-gray-600 hover:text-primary-600'
                  }`}
              >
                {item.name}
              </Link>
            ))}
          </nav>

          {/* User Info & Sign Out */}
          <div className="flex items-center gap-3">
            <div className="hidden md:flex items-center gap-2">
              <span className="text-sm text-gray-700">{displayIdentity}</span>
              {role && <Badge variation="info" size="small">{role}</Badge>}
            </div>
            <Button size="small" onClick={() => void handleSignOut()}>
              Sign Out
            </Button>
            <button
              type="button"
              className="md:hidden p-2 rounded border border-gray-300 text-sm text-gray-700"
              aria-label="Toggle navigation menu"
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((prev) => !prev)}
            >
              Menu
            </button>
          </div>
        </div>

        {/* Mobile Navigation */}
        {mobileMenuOpen && (
          <nav className="md:hidden pb-3 pt-2 border-t border-gray-100 flex flex-col gap-2" aria-label="Mobile Navigation">
            <div className="text-xs text-gray-500 pb-1">
              {displayIdentity} {role ? `(${role})` : ''}
            </div>
            {NAV_ITEMS.map((item) => (
              <Link
                key={item.path}
                to={item.path}
                onClick={() => setMobileMenuOpen(false)}
                className={`text-sm font-medium py-1 ${location.pathname === item.path ? 'text-primary-600' : 'text-gray-700'
                  }`}
              >
                {item.name}
              </Link>
            ))}
          </nav>
        )}
      </div>
    </header>
  );
}
