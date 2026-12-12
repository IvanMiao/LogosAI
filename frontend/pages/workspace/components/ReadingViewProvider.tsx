import { useMemo, useState, type ReactNode } from 'react';
import { ReadingViewContext } from '../reading-view-context';
import { createReadingViewStore } from '../reading-view-storage';

export function ReadingViewProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const [saveFailed, setSaveFailed] = useState(false);
  const [store] = useState(() => createReadingViewStore(userId, setSaveFailed));
  const value = useMemo(() => ({ store, saveFailed }), [store, saveFailed]);
  return <ReadingViewContext.Provider value={value}>{children}</ReadingViewContext.Provider>;
}
