// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Lets the sign-in screen show "that reset link expired" when a bad link was opened.
import { useEffect, useState } from 'react';

let current: string | null = null;
const subs = new Set<(m: string | null) => void>();

export function setRecoveryNotice(m: string | null) {
  current = m;
  subs.forEach((f) => f(m));
}

export function useRecoveryNotice(): string | null {
  const [m, setM] = useState(current);
  // (a message set before this screen mounted is already the initial value)
  useEffect(() => { subs.add(setM); return () => { subs.delete(setM); }; }, []);
  return m;
}
