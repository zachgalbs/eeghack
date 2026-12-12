// One hosted Checkout payment in staging, end to end:
// create session -> open the Bilt checkout page -> poll the session until it is terminal.
import { execFile } from 'node:child_process';
import { createSession, getSession, checkoutUrl } from '../server/bilt/checkout.ts';

const orderId = `eeghack_order_${Date.now()}`;
const session = await createSession({
  integratorCustomerId: 'eeghack_guest',
  orderId,
  lineItems: [
    {
      integratorSkuId: 'lenz_bec',
      title: "Lenz's Deli: bacon, egg and cheese",
      lineItemType: 'PRODUCT',
      quantity: 1,
      unitPriceCents: 850,
      amountCents: 850,
      currency: 'USD',
    },
  ],
  metadata: { venueId: 'lenz-deli', source: 'eeghack-first-run' },
  redirectOverrides: {
    paymentSuccess: 'http://localhost:5173/pilot/order/success',
    sessionCancel: 'http://localhost:5173/pilot/order/cancelled',
    sessionExpired: 'http://localhost:5173/pilot/order/expired',
  },
});
const { launchCode: _omit, ...safe } = session;
console.log('Session created:', safe);
console.log('Opening the staging checkout page. Pay with test Visa 4111 1111 1111 1111, 03/30, 737.');
execFile('open', [checkoutUrl(session)], () => {});

const deadline = Date.now() + 10 * 60_000;
let last = session.status;
while (Date.now() < deadline) {
  await new Promise((r) => setTimeout(r, 3000));
  const current = await getSession(session.sessionId);
  if (current.status !== last) console.log(`status: ${last} -> ${current.status}`);
  last = current.status;
  if (current.status !== 'OPEN') {
    console.log('Final session:', current);
    process.exit(current.status === 'COMPLETED' ? 0 : 1);
  }
}
console.error('Timed out waiting for payment (session still OPEN).');
process.exit(1);
