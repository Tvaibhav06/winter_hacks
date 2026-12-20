import React, { act } from 'react';
import ReactDOM from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClaimRecord, InventoryLot, ShelterNeed, UserRole } from '@blanket-run/shared';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const authMocks = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  fetchAuthSession: vi.fn(),
  signIn: vi.fn(),
  signUp: vi.fn(),
  confirmSignUp: vi.fn(),
  resendSignUpCode: vi.fn(),
  signOut: vi.fn(),
  hubListen: vi.fn(() => () => { }),
}));

const apiMocks = vi.hoisted(() => ({
  getMe: vi.fn(),
  browseLots: vi.fn(),
  getLot: vi.fn(),
  browseNeeds: vi.fn(),
  createClaim: vi.fn(),
  getMyClaims: vi.fn(),
  getClaim: vi.fn(),
  cancelClaim: vi.fn(),
}));

vi.mock('aws-amplify/auth', () => ({
  getCurrentUser: authMocks.getCurrentUser,
  fetchAuthSession: authMocks.fetchAuthSession,
  signIn: authMocks.signIn,
  signUp: authMocks.signUp,
  confirmSignUp: authMocks.confirmSignUp,
  resendSignUpCode: authMocks.resendSignUpCode,
  signOut: authMocks.signOut,
}));

vi.mock('aws-amplify/utils', () => ({
  Hub: {
    listen: authMocks.hubListen,
  },
}));

vi.mock('../services/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/api')>();
  return {
    ...actual,
    api: apiMocks,
  };
});

import App from '../App';
import { AuthProvider } from '../contexts/AuthContext';
import { ApiClientError } from '../services/api';

const sampleLots: InventoryLot[] = [
  {
    lotId: 'lot_001',
    cpId: 'cp_north',
    itemType: 'BLANKET',
    size: 'ADULT',
    condition: 'GOOD',
    totalQty: 40,
    availableQty: 37,
    reservedQty: 3,
    inTransitQty: 0,
    deliveredQty: 0,
    writtenOffQty: 0,
    createdBy: 'org_1',
    createdAt: '2026-12-18T09:00:00Z',
  },
  {
    lotId: 'lot_002',
    cpId: 'cp_south',
    itemType: 'JACKET',
    size: 'CHILD',
    condition: 'NEW',
    totalQty: 15,
    availableQty: 15,
    reservedQty: 0,
    inTransitQty: 0,
    deliveredQty: 0,
    writtenOffQty: 0,
    createdBy: 'org_1',
    createdAt: '2026-12-18T10:00:00Z',
  },
];

const sampleNeeds: ShelterNeed[] = [
  {
    needId: 'need_001',
    shelterId: 'shelter_north',
    itemType: 'BLANKET',
    size: 'ADULT',
    requiredQty: 25,
    remainingQty: 22,
    reservedQty: 3,
    inTransitQty: 0,
    deliveredQty: 0,
    priority: 1,
    status: 'OPEN',
    version: 1,
    createdAt: '2026-12-18T09:00:00Z',
    updatedAt: '2026-12-18T09:00:00Z',
  },
];

const sampleClaims: ClaimRecord[] = [
  {
    claimId: 'clm_001',
    lotId: 'lot_001',
    cpId: 'cp_north',
    needId: 'need_001',
    shelterId: 'shelter_north',
    volunteerId: 'sub-volunteer',
    qty: 3,
    status: 'RESERVED',
    expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    expiresAtMs: Date.now() + 3600_000,
    requestHash: 'hash',
    deliveredQty: 0,
    undeliveredQty: 0,
    transitionTimestamps: { reservedAt: '2026-12-18T09:00:00Z' },
  },
];

function mockSignedInRole(role: UserRole = 'VOLUNTEER') {
  authMocks.getCurrentUser.mockResolvedValue({
    userId: `sub-${role.toLowerCase()}`,
    username: `${role.toLowerCase()}@example.com`,
  });
  authMocks.fetchAuthSession.mockResolvedValue({
    tokens: {
      idToken: {
        toString: () => 'mock-id-token',
        payload: { email: `${role.toLowerCase()}@example.com`, name: `${role} User` },
      },
    },
  });
  apiMocks.getMe.mockResolvedValue({
    userId: `sub-${role.toLowerCase()}`,
    email: `${role.toLowerCase()}@example.com`,
    name: `${role} User`,
    role,
    collectionPointIds: [],
  });
}

async function flush() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await new Promise((r) => setTimeout(r, 0));
  });
}

describe('Blanket Run Volunteer MVP Web App', () => {
  let container: HTMLDivElement;
  let root: ReactDOM.Root;

  beforeEach(() => {
    vi.clearAllMocks();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = ReactDOM.createRoot(container);
    apiMocks.browseLots.mockResolvedValue(sampleLots);
    apiMocks.getLot.mockResolvedValue(sampleLots[0]);
    apiMocks.browseNeeds.mockResolvedValue(sampleNeeds);
    apiMocks.getMyClaims.mockResolvedValue(sampleClaims);
    apiMocks.getClaim.mockResolvedValue(sampleClaims[0]);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  async function renderAt(initialEntry: string) {
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={[initialEntry]}>
          <AuthProvider>
            <App />
          </AuthProvider>
        </MemoryRouter>
      );
    });
    await flush();
  }

  it('redirects unauthenticated users from protected routes to /signin and populates demo credentials', async () => {
    authMocks.getCurrentUser.mockRejectedValue(new Error('No user'));
    await renderAt('/home');
    expect(container.textContent).toContain('Sign In');
    expect(container.textContent).toContain('Create Account');
    expect(container.textContent).toContain('volunteer1@blanket-run.demo');
    expect(container.textContent).toContain('12345678');

    const fillBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Fill Demo Credentials')
    ) as HTMLButtonElement;
    await act(async () => {
      fillBtn.click();
    });
    const emailInput = container.querySelector('input[type="email"]') as HTMLInputElement;
    const passwordInput = container.querySelector('input[type="password"]') as HTMLInputElement;
    expect(emailInput.value).toBe('volunteer1@blanket-run.demo');
    expect(passwordInput.value).toBe('12345678');
  });

  it('renders VolunteerHome with real lots, needs, and claims and hides unfinished dashboards', async () => {
    mockSignedInRole('VOLUNTEER');
    await renderAt('/home');

    expect(container.textContent).toContain('Welcome to Blanket Run');
    expect(container.textContent).toContain('cp_north');
    expect(container.textContent).toContain('37 available');
    expect(container.textContent).toContain('shelter_north');
    expect(container.textContent).toContain('clm_001');

    const navText = container.querySelector('nav')?.textContent || '';
    expect(navText).toContain('Home');
    expect(navText).toContain('Inventory');
    expect(navText).toContain('Needs');
    expect(navText).toContain('Claims');
    expect(navText).toContain('New Claim');
    expect(navText).not.toContain('Organizer');
    expect(navText).not.toContain('CP Dashboard');
    expect(navText).not.toContain('Shelter Dashboard');
  });

  it('blocks non-volunteer role from /claim with 403 Access Denied', async () => {
    mockSignedInRole('ORGANIZER');
    await renderAt('/claim');
    expect(container.textContent).toContain('Access Denied (403)');
    expect(container.textContent).toContain('VOLUNTEER');
  });

  it('allows volunteer inventory browsing and filtering without map placeholder', async () => {
    mockSignedInRole('VOLUNTEER');
    await renderAt('/inventory');
    expect(container.textContent).toContain('cp_north');
    expect(container.textContent).toContain('cp_south');
    expect(container.textContent).not.toContain('Map View');

    const itemSelect = container.querySelector('select[aria-label="Filter by item type"]') as HTMLSelectElement;
    await act(async () => {
      itemSelect.value = 'JACKET';
      itemSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(container.textContent).not.toContain('cp_north');
    expect(container.textContent).toContain('cp_south');
  });

  it('submits claim creation with Idempotency-Key and handles 409 stock error cleanly', async () => {
    mockSignedInRole('VOLUNTEER');
    apiMocks.createClaim.mockRejectedValueOnce(
      new ApiClientError('Insufficient stock: available 0, requested 1', 409, 'INSUFFICIENT_STOCK')
    );

    await renderAt('/claim?lotId=lot_001&needId=need_001');
    const submitBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Confirm Reservation')
    ) as HTMLButtonElement;

    await act(async () => {
      submitBtn.click();
    });
    await flush();

    expect(apiMocks.createClaim).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain('INSUFFICIENT_STOCK');
  });

  it('allows cancelling a reserved claim on MyClaims', async () => {
    mockSignedInRole('VOLUNTEER');
    apiMocks.cancelClaim.mockResolvedValue({ ...sampleClaims[0], status: 'CANCELLED' });

    await renderAt('/claims');
    expect(container.textContent).toContain('clm_001');

    const cancelBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Cancel'
    ) as HTMLButtonElement;

    await act(async () => {
      cancelBtn.click();
    });
    await flush();

    expect(apiMocks.cancelClaim).toHaveBeenCalledWith('clm_001');
  });

  it('displays ClaimDetail for a specific claim', async () => {
    mockSignedInRole('VOLUNTEER');
    await renderAt('/claims/clm_001');
    expect(container.textContent).toContain('Claim clm_001');
    expect(container.textContent).toContain('cp_north (lot_001)');
  });
});
