'use client';

import { createContext, useContext } from 'react';

export type AuthViewer = {
  name: string;
  loginId: string;
  role: string;
};

type AuthContextValue = {
  isLoggedIn: boolean;
  user: AuthViewer | null;
};

const AuthContext = createContext<AuthContextValue>({
  isLoggedIn: false,
  user: null,
});

export function AuthProvider({
  user,
  children,
}: {
  user: AuthViewer | null;
  children: React.ReactNode;
}) {
  return (
    <AuthContext.Provider value={{ isLoggedIn: Boolean(user), user }}>{children}</AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
