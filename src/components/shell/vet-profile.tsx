'use client';

import { createContext, useContext, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';

export type VetHeaderProfile = {
  name: string;
  major: string;
  specialty: string;
  photoUrl: string;
  hospitalName: string;
};

const VetProfileContext = createContext<VetHeaderProfile | null>(null);

const WORKSPACE = ['/home', '/schedule', '/live', '/community', '/me'];

export function VetProfileProvider({
  profile,
  children,
}: {
  profile: VetHeaderProfile | null;
  children: ReactNode;
}) {
  return <VetProfileContext.Provider value={profile}>{children}</VetProfileContext.Provider>;
}

export function useWorkspaceProfile() {
  const profile = useContext(VetProfileContext);
  const pathname = usePathname();
  const workspace = WORKSPACE.some((path) => pathname === path || pathname.startsWith(`${path}/`));
  if (!workspace || !profile?.name) return null;
  return profile;
}

export function profileCaption(profile: VetHeaderProfile) {
  const subject = profile.specialty || profile.major;
  const major = profile.major && profile.major !== subject ? profile.major : '';
  return [subject, major, profile.hospitalName].filter(Boolean).join(' · ');
}
