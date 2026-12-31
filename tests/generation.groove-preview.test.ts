import { describe, expect, it } from 'vitest';
import { groovePreviews } from '@sudobility/music_lib';

describe('groove preview families', () => {
  it('filters the same style by meter and resolves the saved family in edited style text', () => {
    const family = groovePreviews('funk', null, '4/4')[0];
    expect(family).toBeDefined();
    expect(groovePreviews('custom style', family.name, '4/4')).toContainEqual(
      family
    );
    expect(groovePreviews('funk', family.name, '3/4')).toEqual([]);
    expect(groovePreviews('jazz waltz', null, '3/4')[0].name).toBe(
      'Measured jazz waltz pulse'
    );
  });
});
