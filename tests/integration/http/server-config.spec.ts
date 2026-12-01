import { describe, expect, it } from 'vitest';
import { readPort } from '@/infra/http/server-config';

describe('server port configuration', () => {
  it('uses the configured port', () => {
    expect(readPort('3333')).toBe(3333);
    expect(readPort('49152')).toBe(49152);
  });

  it.each([undefined, '', ' ', '0', '-1', '65536', '3333.5', '3333abc'])(
    'rejects missing or invalid port %s',
    (value) => {
      expect(() => readPort(value)).toThrow('PORT must be an integer between 1 and 65535');
    },
  );
});
