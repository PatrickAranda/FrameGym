import { Test } from '@nestjs/testing';
import { FIREBASE_AUTH, FIREBASE_FIRESTORE } from '../auth/auth.constants';
import { AccountModule } from './account.module';
import { AccountController } from './account.controller';

describe('AccountModule (inyección de dependencias)', () => {
  it('resuelve el controlador con Firebase simulado', async () => {
    const mod = await Test.createTestingModule({ imports: [AccountModule] })
      .overrideProvider(FIREBASE_AUTH)
      .useValue({})
      .overrideProvider(FIREBASE_FIRESTORE)
      .useValue({})
      .compile();
    expect(mod.get(AccountController)).toBeDefined();
  });
});
