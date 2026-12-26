import { AccountService } from './account.service';

describe('AccountService.paymentSummary', () => {
  const svc = new AccountService(
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
  );
  const summary = (u: any) => (svc as any).paymentSummary(u);

  it('nunca expone el número completo de la tarjeta', () => {
    const r = summary({
      savedCard: {
        cardNumber: '4111 1111 1111 1234',
        last4: '1234',
        expiry: '12/28',
      },
      lastPaymentMethod: 'Tarjeta terminada en 1234',
    });
    expect(r).toEqual({
      method: 'Tarjeta terminada en 1234',
      brand: 'Visa',
      last4: '1234',
      expiry: '12/28',
      saved: true,
    });
    expect(JSON.stringify(r)).not.toContain('4111');
  });

  it('usa el método del último pago cuando no hay tarjeta guardada', () => {
    expect(
      summary({ lastPaymentMethod: 'Tarjeta terminada en 9876' }),
    ).toMatchObject({
      last4: '9876',
      saved: false,
    });
  });

  it('devuelve null si no hay pagos', () => {
    expect(summary({})).toBeNull();
  });
});
