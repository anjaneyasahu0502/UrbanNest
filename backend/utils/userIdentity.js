function normalizeIdentifier(value) {
    return String(value || '').trim().toLowerCase();
}

function escapeRegex(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function identifierRegex(value) {
    const normalized = normalizeIdentifier(value);
    return new RegExp(`^${escapeRegex(normalized)}$`, 'i');
}

function buildUserIdentifierQuery(identifier) {
    const pattern = identifierRegex(identifier);
    return {
        $or: [
            { username: pattern },
            { email: pattern },
        ],
    };
}

function buildRegistrationDuplicateQuery(username, email) {
    return {
        $or: [
            { username: identifierRegex(username) },
            { email: identifierRegex(email) },
        ],
    };
}

module.exports = {
    normalizeIdentifier,
    buildUserIdentifierQuery,
    buildRegistrationDuplicateQuery,
};
