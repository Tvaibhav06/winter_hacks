/**
 * Blanket Run - Main App Component
 * Mobile-first responsive layout with role-based navigation.
 */

import React from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuthState } from '@aws-amplify/ui-react';
import VolunteerHome from './pages/VolunteerHome';
import SignIn from './pages/SignIn';
import InventoryBrowse from './pages/InventoryBrowse';
import LotDetail from './pages/LotDetail';
import NeedBrowse from './pages/NeedBrowse';
import NeedDetail from './pages/NeedDetail';
import ClaimFlow from './pages/ClaimFlow';
import MyClaims from './pages/MyClaims';
import ClaimDetail from './pages/ClaimDetail';
import CollectionPointDashboard from './pages/CollectionPointDashboard';
import ShelterDashboard from './pages/ShelterDashboard';
import OrganizerDashboard from './pages/OrganizerDashboard';
import Header from './components/Header';

function App() {
  const location = useLocation();
  const { user } = useAuthState();

  // Check if this is a protected route
  const isProtectedRoute = !location.pathname.startsWith('/signin');

  return (
    <div className="min-h-screen bg-gray-50">
      {isProtectedRoute && user && <Header />}
      <main className="container mx-auto px-4 py-4">
        <Routes>
          <Route path="/signin" element={<SignIn />} />
          <Route path="/" element={user ? <Navigate to="/home" /> : <Navigate to="/signin" />} />
          <Route path="/home" element={<VolunteerHome />} />
          <Route path="/inventory" element={<InventoryBrowse />} />
          <Route path="/lots/:lotId" element={<LotDetail />} />
          <Route path="/needs" element={<NeedBrowse />} />
          <Route path="/needs/:needId" element={<NeedDetail />} />
          <Route path="/claim" element={<ClaimFlow />} />
          <Route path="/claims" element={<MyClaims />} />
          <Route path="/claims/:claimId" element={<ClaimDetail />} />
          <Route path="/cp-dashboard" element={<CollectionPointDashboard />} />
          <Route path="/shelter-dashboard" element={<ShelterDashboard />} />
          <Route path="/organizer" element={<OrganizerDashboard />} />
          <Route path="*" element={<div className="text-center py-10">Page not found</div>} />
        </Routes>
      </main>
    </div>
  );
}

export default App;