import React from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { Alert, Button, Card, Loader } from '@aws-amplify/ui-react';
import type { UserRole } from '@blanket-run/shared';
import { getDefaultRouteForRole, useAuth } from '../contexts/AuthContext';

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: UserRole[];
}

export default function ProtectedRoute({ children, allowedRoles }: ProtectedRouteProps) {
  const location = useLocation();
  const { isLoading, isAuthenticated, user, profile, profileStatus, profileError, refreshProfile } = useAuth();

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-16 gap-3" role="status" aria-live="polite">
        <Loader size="large" />
        <p className="text-sm text-gray-600">Checking authentication session...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/signin" state={{ from: location.pathname + location.search }} replace />;
  }

  if (allowedRoles && allowedRoles.length > 0) {
    if (!profile) {
      return (
        <Card variation="outlined" className="max-w-xl mx-auto mt-8 p-6 bg-white rounded-lg border border-gray-200 shadow-sm">
          <Alert variation="warning" heading="Account Profile Required">
            {profileError ||
              `Signed in as ${user?.email || user?.sub}, but your role could not be verified from the backend (${profileStatus}).`}
          </Alert>
          <p className="text-sm text-gray-600 mt-3">
            Cognito Subject (<code>sub</code>): <code>{user?.sub}</code>
          </p>
          <div className="mt-4 flex gap-3">
            <Button variation="primary" onClick={() => void refreshProfile()}>
              Retry Profile Check
            </Button>
            <Link to="/home">
              <Button>Go to Home</Button>
            </Link>
          </div>
        </Card>
      );
    }

    if (!allowedRoles.includes(profile.role)) {
      return (
        <Card variation="outlined" className="max-w-xl mx-auto mt-8 p-6 bg-white rounded-lg border border-gray-200 shadow-sm">
          <Alert variation="error" heading="Access Denied (403)">
            Your current role (<strong>{profile.role}</strong>) does not have permission to access this page.
            Required role: {allowedRoles.join(' or ')}.
          </Alert>
          <div className="mt-4">
            <Link to={getDefaultRouteForRole(profile.role)}>
              <Button variation="primary">Go to My Dashboard</Button>
            </Link>
          </div>
        </Card>
      );
    }
  }

  return <>{children}</>;
}
