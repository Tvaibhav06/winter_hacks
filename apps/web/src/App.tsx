/**
 * Blanket Run - Main App Component
 * Mobile-first responsive layout focused on the Volunteer MVP workflow.
 */

import React from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './contexts/AuthContext';
import VolunteerHome from './pages/VolunteerHome';
import SignIn from './pages/SignIn';
import InventoryBrowse from './pages/InventoryBrowse';
import LotDetail from './pages/LotDetail';
import NeedBrowse from './pages/NeedBrowse';
import NeedDetail from './pages/NeedDetail';
import ClaimFlow from './pages/ClaimFlow';
import MyClaims from './pages/MyClaims';
import ClaimDetail from './pages/ClaimDetail';
import Header from './components/Header';
import ProtectedRoute from './components/ProtectedRoute';

function RootRedirect() {
  const { isLoading, isAuthenticated } = useAuth();
  if (isLoading) return null;
  return <Navigate to={isAuthenticated ? '/home' : '/signin'} replace />;
}

function App() {
  const location = useLocation();
  const { isAuthenticated } = useAuth();

  const isSignInRoute = location.pathname.startsWith('/signin');

  return (
    <div className="min-h-screen bg-gray-50">
      {!isSignInRoute && isAuthenticated && <Header />}
      <main className="container mx-auto px-4 py-4">
        <Routes>
          <Route path="/signin" element={<SignIn />} />
          <Route path="/" element={<RootRedirect />} />
          <Route
            path="/home"
            element={
              <ProtectedRoute>
                <VolunteerHome />
              </ProtectedRoute>
            }
          />
          <Route
            path="/inventory"
            element={
              <ProtectedRoute>
                <InventoryBrowse />
              </ProtectedRoute>
            }
          />
          <Route
            path="/lots/:lotId"
            element={
              <ProtectedRoute>
                <LotDetail />
              </ProtectedRoute>
            }
          />
          <Route
            path="/needs"
            element={
              <ProtectedRoute>
                <NeedBrowse />
              </ProtectedRoute>
            }
          />
          <Route
            path="/needs/:needId"
            element={
              <ProtectedRoute>
                <NeedDetail />
              </ProtectedRoute>
            }
          />
          <Route
            path="/claim"
            element={
              <ProtectedRoute allowedRoles={['VOLUNTEER']}>
                <ClaimFlow />
              </ProtectedRoute>
            }
          />
          <Route
            path="/claims"
            element={
              <ProtectedRoute>
                <MyClaims />
              </ProtectedRoute>
            }
          />
          <Route
            path="/claims/:claimId"
            element={
              <ProtectedRoute>
                <ClaimDetail />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/home" replace />} />
        </Routes>
      </main>
    </div>
  );
}

export default App;
