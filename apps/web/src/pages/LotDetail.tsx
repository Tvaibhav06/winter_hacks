/**
 * Blanket Run - Lot Detail Page
 * Shows inventory buckets, attributes, and compatible needs from the API.
 */

import React from 'react';
import { Alert, Button, Card, Loader } from '@aws-amplify/ui-react';
import { useParams, Link } from 'react-router-dom';
import type { InventoryLot, ShelterNeed } from '@blanket-run/shared';
import { api, ApiClientError } from '../services/api';

const ProgressBar = ({ value, color }: { value: number; color: 'success' | 'warning' }) => (
  <div className="w-full bg-gray-200 rounded-full h-4 mb-2 overflow-hidden" role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}>
    <div
      className={`h-4 ${color === 'success' ? 'bg-green-500' : 'bg-yellow-500'}`}
      style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
    />
  </div>
);

export default function LotDetail() {
  const { lotId } = useParams<{ lotId: string }>();
  const [lot, setLot] = React.useState<InventoryLot | null>(null);
  const [compatibleNeeds, setCompatibleNeeds] = React.useState<ShelterNeed[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [needsError, setNeedsError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;

    async function load() {
      if (!lotId) {
        setError('Missing lot ID');
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);
      setNeedsError(null);

      let loadedLot: InventoryLot | null = null;
      try {
        loadedLot = await api.getLot(lotId);
      } catch (err) {
        if (err instanceof ApiClientError && err.isNotImplemented) {
          // Fallback to scanning GET /api/v1/inventory-lots if GET /inventory-lots/{id} returns 501
          try {
            const allLots = await api.browseLots();
            loadedLot = allLots.find((l) => l.lotId === lotId) || null;
            if (!loadedLot) {
              setError(`Lot ${lotId} was not found.`);
            }
          } catch (listErr) {
            setError(listErr instanceof Error ? listErr.message : 'Failed to load lot details');
          }
        } else {
          setError(err instanceof Error ? err.message : 'Failed to load lot details');
        }
      }

      if (!active) return;
      setLot(loadedLot);

      if (loadedLot) {
        try {
          const needs = await api.browseNeeds();
          if (!active) return;
          setCompatibleNeeds(
            needs.filter(
              (n) =>
                n.status === 'OPEN' &&
                n.itemType === loadedLot!.itemType &&
                (!n.size || n.size === loadedLot!.size)
            )
          );
        } catch (err) {
          if (!active) return;
          setNeedsError(
            err instanceof ApiClientError && err.isNotImplemented
              ? 'Compatible needs endpoint is not yet implemented on the backend (501 NOT_IMPLEMENTED).'
              : err instanceof Error
              ? err.message
              : 'Failed to load compatible needs'
          );
        }
      }

      if (active) setLoading(false);
    }

    void load();
    return () => {
      active = false;
    };
  }, [lotId]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12 gap-2 text-gray-600">
        <Loader /> Loading lot details...
      </div>
    );
  }

  if (error || !lot) {
    return (
      <div className="space-y-4">
        <Alert variation="error">{error || 'Lot not found'}</Alert>
        <Link to="/inventory">
          <Button>Back to Inventory</Button>
        </Link>
      </div>
    );
  }

  const total = Math.max(lot.totalQty, 1);
  const availablePercent = (lot.availableQty / total) * 100;
  const reservedPercent = (lot.reservedQty / total) * 100;

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Inventory Lot Details</h1>
          <p className="text-gray-600">Lot: {lot.lotId}</p>
        </div>
        <Link to="/inventory">
          <Button>Back to Inventory</Button>
        </Link>
      </div>

      {/* Inventory Summary */}
      <Card variation="outlined" padding="0" className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-200">
          <h2 className="text-lg font-semibold">Stock Summary</h2>
        </div>
        <div className="p-4">
          <div className="space-y-4">
            <div>
              <div className="flex justify-between mb-1">
                <span className="text-sm font-medium">Available</span>
                <span className="text-sm">{lot.availableQty} / {lot.totalQty}</span>
              </div>
              <ProgressBar value={availablePercent} color="success" />
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <span className="text-sm font-medium">Reserved</span>
                <span className="text-sm">{lot.reservedQty}</span>
              </div>
              <ProgressBar value={reservedPercent} color="warning" />
            </div>

            <div className="grid grid-cols-3 gap-4 text-center mt-4">
              <div>
                <p className="text-xs text-gray-500">In Transit</p>
                <p className="font-medium">{lot.inTransitQty}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Delivered</p>
                <p className="font-medium">{lot.deliveredQty}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Written Off</p>
                <p className="font-medium">{lot.writtenOffQty}</p>
              </div>
            </div>
          </div>
        </div>
      </Card>

      {/* Lot Details */}
      <Card variation="outlined" padding="0" className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-200">
          <h2 className="text-lg font-semibold">Lot Details</h2>
        </div>
        <div className="p-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <h3 className="font-medium mb-2">Attributes</h3>
              <dl className="space-y-2 text-sm">
                <div>
                  <dt className="text-gray-500">Collection Point</dt>
                  <dd>{lot.cpId}</dd>
                </div>
                <div>
                  <dt className="text-gray-500">Item Type</dt>
                  <dd>{lot.itemType}</dd>
                </div>
                <div>
                  <dt className="text-gray-500">Size</dt>
                  <dd>{lot.size || 'Any'}</dd>
                </div>
                <div>
                  <dt className="text-gray-500">Condition</dt>
                  <dd>{lot.condition}</dd>
                </div>
              </dl>
            </div>
            <div>
              <h3 className="font-medium mb-2">Audit</h3>
              <p className="text-sm text-gray-600">Created: {lot.createdAt}</p>
            </div>
          </div>
        </div>
      </Card>

      {/* Compatible Needs */}
      <Card variation="outlined" padding="0" className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-200">
          <h2 className="text-lg font-semibold">Compatible Needs</h2>
        </div>
        <div className="p-4">
          {needsError ? (
            <Alert variation="info">{needsError}</Alert>
          ) : compatibleNeeds.length > 0 ? (
            <div className="space-y-3">
              {compatibleNeeds.map((need) => (
                <Link key={need.needId} to={`/needs/${need.needId}`} className="block">
                  <div className="border rounded-lg p-3 hover:bg-gray-50">
                    <div className="flex justify-between items-start">
                      <div>
                        <h3 className="font-medium">{need.shelterId}</h3>
                        <p className="text-sm text-gray-600">
                          Priority {need.priority} • {need.remainingQty} remaining
                        </p>
                      </div>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <p className="text-gray-500">No compatible open needs found</p>
          )}
        </div>
      </Card>

      {lot.availableQty > 0 && (
        <div className="sticky bottom-4">
          <Link to={`/claim?lotId=${lot.lotId}`}>
            <Button variation="primary" className="w-full text-lg py-3" size="large">
              Claim {lot.availableQty} Available
            </Button>
          </Link>
        </div>
      )}
    </div>
  );
}
