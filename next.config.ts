import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  allowedDevOrigins: ['192.168.10.168', 'localhost', '127.0.0.1'],
  agentRules: false,
  serverExternalPackages: ['@prisma/client', 'prisma', 'kafkajs', 'mongodb'],
};

export default nextConfig;
