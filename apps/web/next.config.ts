import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const config: NextConfig = {
  output: 'standalone',
  transpilePackages: ['@syndic/finance', '@syndic/shared'],
  experimental: { serverActions: { bodySizeLimit: '10mb' } },
};

export default withNextIntl(config);
