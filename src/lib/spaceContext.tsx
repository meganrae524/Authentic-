// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Which Space you're in right now. Chat and Today both follow it.
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import type { SpaceKey } from './spaces';

const Ctx = createContext<{ space: SpaceKey; setSpace: (s: SpaceKey) => void }>({ space: 'all', setSpace: () => {} });

export function SpaceProvider({ children }: { children: ReactNode }) {
  const [space, setSpace] = useState<SpaceKey>('all');
  const value = useMemo(() => ({ space, setSpace }), [space]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useSpace = () => useContext(Ctx);
