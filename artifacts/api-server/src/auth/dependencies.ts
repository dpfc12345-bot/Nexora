import type { AuthStore } from './store';
import type { SessionOptions } from './session';

export interface AuthDependencies {
  store: AuthStore;
  session: SessionOptions;
}
