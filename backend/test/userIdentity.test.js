const {
  normalizeIdentifier,
  buildUserIdentifierQuery,
  buildRegistrationDuplicateQuery,
} = require('../utils/userIdentity');

describe('user identity matching', () => {
  test('normalizes signup and login identifiers consistently', () => {
    expect(normalizeIdentifier('  AnjaNeya0502  ')).toBe('anjaneya0502');
    expect(buildUserIdentifierQuery(' AnjaNeya0502 ')).toEqual({
      $or: [
        { username: /^anjaneya0502$/i },
        { email: /^anjaneya0502$/i },
      ],
    });
  });

  test('escapes regex characters in identifiers', () => {
    expect(buildUserIdentifierQuery('first.last+tag@example.test').$or[1].email).toEqual(
      /^first\.last\+tag@example\.test$/i
    );
  });

  test('checks both normalized username and email for signup duplicates', () => {
    expect(buildRegistrationDuplicateQuery('NewUser', 'USER@example.test')).toEqual({
      $or: [
        { username: /^newuser$/i },
        { email: /^user@example\.test$/i },
      ],
    });
  });
});
