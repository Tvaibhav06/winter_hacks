/**
 * Blanket Run - Volunteer Home Page
 * Displays open needs, available lots, nearby locations, and active claims.
 */

import React from 'react';
import { Card, Badge, Button } from '@aws-amplify/ui-react';
import { Link } from 'react-router-dom';

// Mock data for MVP - will be replaced with real API calls
const mockOpenNeeds = [
  { needId: 'need_001', shelter: 'North Shelter', itemType: 'BLANKET', size: 'ADULT', remaining: 10, priority: 1 },
  { needId: 'need_002', shelter: 'South Shelter', itemType: 'JACKET', size: 'ADULT', remaining: 5, priority: 2 },
];

const mockAvailableLots = [
  { lotId: 'lot_001', cp: 'North Collection Center', itemType: 'BLANKET', size: 'ADULT', available: 25, distance: '0.5 km' },
  { lotId: 'lot_002', cp: 'South Relief Hub', itemType: 'JACKET', size: 'ADULT', available: 10, distance: '1.2 km' },
];

export default function VolunteerHome() {
  const [location] = React.useState<{lat: number; lng: number} | null>(null);
  const [permissionDenied, setPermissionDenied] = React.useState(false);

  React.useEffect(() => {
    // Try to get user location
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          // Location obtained
        },
        () => {
          setPermissionDenied(true);
        }
      );
    }
  }, []);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Welcome to Blanket Run</h1>
        <p className="text-gray-600 mt-1">Coordinate donations and distribution</p>
      </div>

      {/* Location Warning */}
      {permissionDenied && (
        <Card className="bg-yellow-50 border-yellow-200">
          <p className="text-sm text-yellow-800">
            Location access denied. Showing unsorted list of locations.
            <button className="ml-2 underline text-yellow-800">Enable location</button>
          </p>
        </Card>
      )}

      {/* Active Claims Summary */}
      <Card>
        <Card.Header>
          <h2 className="text-lg font-semibold">My Active Claims</h2>
        </Card.Header>
        <Card.Body>
          <p className="text-gray-600">No active claims</p>
          <Link to="/claims" className="mt-2 inline-block">
            <Button>View All Claims</Button>
          </Link>
        </Card.Body>
      </Card>

      {/* Open Needs Section */}
      <Card>
        <Card.Header>
          <h2 className="text-lg font-semibold">Open Needs Near You</h2>
        </Card.Header>
        <Card.Body>
          <div className="space-y-3">
            {mockOpenNeeds.map((need) => (
              <Link key={need.needId} to={`/needs/${need.needId}`} className="block">
                <div className="border rounded-lg p-3 hover:bg-gray-50">
                  <div className="flex justify-between items-start">
                    <div>
                      <h3 className="font-medium">{need.shelter}</h3>
                      <p className="text-sm text-gray-600">{need.itemType} • {need.size || 'Any size'}</p>
                    </div>
                    <Badge color={need.priority === 1 ? 'success' : 'warning'}>{need.remaining} remaining</Badge>
                  </div>
                </div>
              </Link>
            ))}
          </div>
          <Link to="/needs" className="mt-3 inline-block">
            <Button variant="link">View All Needs</Button>
          </Link>
        </Card.Body>
      </Card>

      {/* Available Inventory Section */}
      <Card>
        <Card.Header>
          <h2 className="text-lg font-semibold">Available Inventory</h2>
        </Card.Header>
        <Card.Body>
          <div className="space-y-3">
            {mockAvailableLots.map((lot) => (
              <Link key={lot.lotId} to={`/lots/${lot.lotId}`} className="block">
                <div className="border rounded-lg p-3 hover:bg-gray-50">
                  <div className="flex justify-between items-start">
                    <div>
                      <h3 className="font-medium">{lot.cp}</h3>
                      <p className="text-sm text-gray-600">{lot.itemType} • {lot.size} • {lot.available} available</p>
                      <p className="text-xs text-gray-500">{lot.distance}</p>
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
          <Link to="/inventory" className="mt-3 inline-block">
            <Button variant="link">Browse All Inventory</Button>
          </Link>
        </Card.Body>
      </Card>

      {/* Quick Actions */}
      <Card>
        <Card.Header>
          <h2 className="text-lg font-semibold">Quick Actions</h2>
        </Card.Header>
        <Card.Body>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Link to="/inventory">
              <Button className="w-full">Browse Lots</Button>
            </Link>
            <Link to="/needs">
              <Button className="w-full">Browse Needs</Button>
            </Link>
            <Link to="/claim">
              <Button className="w-full">Make a Claim</Button>
            </Link>
            <Link to="/claims">
              <Button variant="outlined" className="w-full">My Claims</Button>
            </Link>
          </div>
        </Card.Body>
      </Card>
    </div>
  );
}