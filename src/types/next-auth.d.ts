import 'next-auth';
import 'next-auth/jwt';

declare module 'next-auth/jwt' {
  interface JWT {
    springAccessToken?: string;
    refreshToken?: string;
    loginId?: string;
    role?: string;
    id?: string;
  }
}

declare module 'next-auth' {
  interface Session {
    accessToken?: string;
    user: {
      id: string;
      name: string;
      email: string;
      loginId: string;
      role: string;
    };
  }

  interface User {
    loginId: string;
    accessToken: string;
    refreshToken: string;
    role: string;
  }
}
