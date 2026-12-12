import type { NavigateOptions, To } from 'react-router';

// App uses BrowserRouter. Only the data and framework routers return a promise.
declare module 'react-router' {
  interface NavigateFunction {
    (to: To, options?: NavigateOptions): void;
    (delta: number): void;
  }
}
