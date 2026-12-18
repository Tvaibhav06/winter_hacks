/**
 * Blanket Run - Organizer Dashboard
 * Global view of inventory, claims, needs, and role management.
 */

import React from 'react';
import { Card, Button, Badge, Table } from '@aws-amplify/ui-react';

// Mock data for MVP
const globalStats = {
  totalLots: 25,
  totalNeeds: 15,
  totalClaims: 50,
  activeClaims: 12,
  overdueClaims: 3,
  overCommittedNeeds: 2,
};

const activeClaims = [
  { claimId: 'clm_001', volunteer: 'Volunteer 1', item: 'Blanket × 3', lot: 'lot_001', expiresIn: '2h 15m' },
  { claimId: 'clm_002', volunteer: 'Volunteer 2', item: 'Jacket × 2', lot: 'lot_002', expiresIn: 'Overdue' },
  { claimId: 'clm_003', volunteer: 'Volunteer 3', item: 'Jacket × 1', lot: 'lot_003', expiresIn: '1h 30m' },
];

const overCommittedNeeds = [
  { needId: 'need_001', shelter: 'North Shelter', itemType: 'BLANKET', overAmount: 5 },
  { needId: 'need_002', shelter: 'South Shelter', itemType: 'JACKET', overAmount: 3 },
];

const pendingDisposition = [
  { claimId: 'clm_101', volunteer: 'Volunteer 5', delivered: 2, undelivered: 1, lotId: 'lot_005' },
];

export default function OrganizerDashboard() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Organizer Dashboard</h1>

      {/* Global Stats */}
      <div className="grid grid-cols-1 md:grid-cols-6 gap-4">
        <Card>
          <Card.Body>
            <div className="text-center">
              <p className="text-2xl font-bold text-primary-600">{globalStats.totalLots}</p>
              <p className="text-sm text-gray-600">Lots</p>
            </div>
          </Card.Body>
        </Card>
        <Card>
          <Card.Body>
            <div className="text-center">
              <p className="text-2xl font-bold text-blue-600">{globalStats.totalNeeds}</p>
              <p className="text-sm text-gray-600">Needs</p>
            </div>
          </Card.Body>
        </Card>
        <Card>
          <Card.Body>
            <div className="text-center">
              <p className="text-2xl font-bold text-green-600">{globalStats.activeClaims}</p>
              <p className="text-sm text-gray-600">Active Claims</p>
            </div>
          </Card.Body>
        </Card>
        <Card>
          <Card.Body>
            <div className="text-center">
              <p className="text-2xl font-bold text-yellow-600">{globalStats.overdueClaims}</p>
              <p className="text-sm text-gray-600">Overdue</p>
            </div>
          </Card.Body>
        </Card>
        <Card>
          <Card.Body>
            <div className="text-center">
              <p className="text-2xl font-bold text-red-600">{globalStats.overCommittedNeeds}</p>
              <p className="text-sm text-gray-600">Over-committed</p>
            </div>
          </Card.Body>
        </Card>
        <Card>
          <Card.Body>
            <div className="text-center">
              <p className="text-2xl font-bold text-purple-600">{globalStats.totalClaims}</p>
              <p className="text-sm text-gray-600">Total Claims</p>
            </div>
          </Card.Body>
        </Card>
      </div>

      {/* Active Claims */}
      <Card>
        <Card.Header>
          <div className="flex justify-between items-center">
            <h2 className="text-lg font-semibold">Active Claims</h2>
            <Badge color="warning">12 pending</Badge>
          </div>
        </Card.Header>
        <Card.Body>
          <Table>
            <thead>
              <tr>
                <th>Claim ID</th>
                <th>Volunteer</th>
                <th>Item</th>
                <th>Lot</th>
                <th>Expires</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {activeClaims.map((claim) => (
                <tr key={claim.claimId}>
                  <td>{claim.claimId}</td>
                  <td>{claim.volunteer}</td>
                  <td>{claim.item}</td>
                  <td>{claim.lot}</td>
                  <td>
                    <span className={claim.expiresIn === 'Overdue' ? 'text-danger font-medium' : 'text-orange-600'}>
                      {claim.expiresIn}
                    </span>
                  </td>
                  <td>
                    <Button size="small" color="warning">Cancel</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card.Body>
      </Card>

      {/* Over-committed Needs */}
      {overCommittedNeeds.length > 0 && (
        <Card className="bg-yellow-50 border-yellow-200">
          <Card.Header>
            <h2 className="text-lg font-semibold text-yellow-800">Over-committed Needs</h2>
          </Card.Header>
          <Card.Body>
            <div className="space-y-2">
              {overCommittedNeeds.map((need) => (
                <div key={need.needId} className="border-l-4 border-yellow-400 pl-4">
                  <p className="font-medium">{need.shelter} - {need.itemType}</p>
                  <p className="text-sm text-yellow-700">
                    Over-committed by {need.overAmount} units
                  </p>
                </div>
              ))}
            </div>
            <Button className="mt-3" color="warning">
              Review All Over-commitments
            </Button>
          </Card.Body>
        </Card>
      )}

      {/* Pending Disposition */}
      {pendingDisposition.length > 0 && (
        <Card>
          <Card.Header>
            <h2 className="text-lg font-semibold">Pending Disposition</h2>
          </Card.Header>
          <Card.Body>
            <p className="text-sm text-gray-600 mb-4">
              {pendingDisposition.length} claims have undelivered remainders
            </p>
            <Table>
              <thead>
                <tr>
                  <th>Claim ID</th>
                  <th>Volunteer</th>
                  <th>Delivered</th>
                  <th>Undelivered</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {pendingDisposition.map((claim) => (
                  <tr key={claim.claimId}>
                    <td>{claim.claimId}</td>
                    <td>{claim.volunteer}</td>
                    <td>{claim.delivered}</td>
                    <td>{claim.undelivered}</td>
                    <td>
                      <div className="flex gap-2">
                        <Button size="small" color="info">Return to Lot</Button>
                        <Button size="small" color="danger">Write Off</Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card.Body>
        </Card>
      )}

      {/* Role Assignment */}
      <Card>
        <Card.Header>
          <h2 className="text-lg font-semibold">Role Management</h2>
        </Card.Header>
        <Card.Body>
          <p className="text-sm text-gray-600 mb-4">
            Assign elevated roles and ownership to users
          </p>
          <Button>
            Manage Users & Roles
          </Button>
        </Card.Body>
      </Card>
    </div>
  );
}