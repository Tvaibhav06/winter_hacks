/**
 * Blanket Run - Header Component
 * Navigation header with role-aware navigation.
 */

import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { SignOutButton } from '@aws-amplify/ui-react';
import { useAuthState } from '@aws-amplify/ui-react';

export default function Header() {
  const location = useLocation();
  const { user } = useAuthState();

  if (!user) return null;

  // Parse user from email (simple heuristic for MVP)
  const userEmail = user.signInUserEmail || user.username || '';

  // Simple role detection for MVP (would be from API in production)
  const role = userEmail.includes('org') ? 'ORGANIZER' :
               userEmail.includes('cp') ? 'CP_MANAGER' :
               userEmail.includes('shelter') ? 'SHELTER_COORDINATOR' : 'VOLUNTEER';

  const navItems = [
    { name: 'Home', path: '/home', roles: ['VOLUNTEER', 'ORGANIZER'] },
    { name: 'Inventory', path: '/inventory', roles: ['VOLUNTEER', 'CP_MANAGER', 'ORGANIZER'] },
    { name: 'Needs', path: '/needs', roles: ['VOLUNTEER', 'ORGANIZER'] },
    { name: 'Claims', path: '/claims', roles: ['VOLUNTEER', 'ORGANIZER'] },
    { name: 'My Dashboard', path: role === 'ORGANIZER' ? '/organizer' :
                              role === 'CP_MANAGER' ? '/cp-dashboard' :
                              role === 'SHELTER_COORDINATOR' ? '/shelter-dashboard' : '/home',
      roles: ['VOLUNTEER', 'CP_MANAGER', 'SHELTER_COORDINATOR', 'ORGANIZER'] },
  ];

  return (
    <header className="bg-white border-b border-gray-200 sticky top-0 z-10">
      <div className="container mx-auto px-4">
        <div className="flex justify-between items-center h-16">
          {/* Logo/Title */}
          <Link to="/home" className="text-xl font-bold text-primary-600">
            Blanket Run
          </Link>

          {/* Navigation */}
          <nav className="hidden md:flex gap-6">
            {navItems
              .filter(item => item.roles.includes(role))
              .map(item => (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`text-sm font-medium transition-colors ${
                    location.pathname === item.path
                      ? 'text-primary-600'
                      : 'text-gray-600 hover:text-primary-600'
                  }`}
                >
                  {item.name}
                </Link>
              ))
            }
          </nav>

          {/* User Info & Sign Out */}
          <div className="flex items-center gap-4">
            <span className="text-sm text-gray-600 hidden md:block">
              {userEmail}
            </span>
            <SignOutButton>
              <Button size="small" variant="outlined">Sign Out</Button>
            </SignOutButton>
          </div>
        </div>
      </div>
    </header>
  );
}