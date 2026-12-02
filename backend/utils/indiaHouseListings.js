const REQUIRED_HEADERS = [
    'city',
    'locality',
    'bedrooms',
    'bathrooms',
    'sqft_living',
    'sqft_lot',
    'floors',
    'year_built',
    'year_renovated',
    'property_type',
    'parking',
    'facing',
    'lift',
    'furnishing',
    'nearby_schools',
    'nearby_hospitals',
    'society',
    'balcony',
    'garden',
    'price',
];

function parseCsvRows(text) {
    const rows = [];
    let row = [];
    let field = '';
    let insideQuotes = false;

    for (let index = 0; index < text.length; index += 1) {
        const character = text[index];

        if (insideQuotes) {
            if (character === '"' && text[index + 1] === '"') {
                field += '"';
                index += 1;
            } else if (character === '"') {
                insideQuotes = false;
            } else if (character === '\r' && text[index + 1] === '\n') {
                field += '\n';
                index += 1;
            } else {
                field += character;
            }
            continue;
        }

        if (character === '"') {
            if (field.length) {
                throw new Error('Malformed CSV: quote inside an unquoted field.');
            }
            insideQuotes = true;
        } else if (character === ',') {
            row.push(field);
            field = '';
        } else if (character === '\n' || character === '\r') {
            row.push(field);
            if (row.some((value) => value.length)) rows.push(row);
            row = [];
            field = '';
            if (character === '\r' && text[index + 1] === '\n') index += 1;
        } else {
            field += character;
        }
    }

    if (insideQuotes) {
        throw new Error('Malformed CSV: unterminated quoted field.');
    }
    if (field.length || row.length) {
        row.push(field);
        if (row.some((value) => value.length)) rows.push(row);
    }

    return rows;
}

function requiredText(record, field, lineNumber) {
    const value = String(record[field] || '').trim();
    if (!value) {
        throw new Error(`CSV line ${lineNumber}: ${field} is required.`);
    }
    return value;
}

function numericValue(record, field, lineNumber) {
    const value = Number(record[field]);
    if (!Number.isFinite(value) || value < 0) {
        throw new Error(`CSV line ${lineNumber}: ${field} must be a non-negative number.`);
    }
    return value;
}

function parseHousePriceCsv(text) {
    const [rawHeaders, ...rows] = parseCsvRows(String(text || ''));
    if (!rawHeaders) {
        throw new Error('The house-price CSV is empty.');
    }

    const headers = rawHeaders.map((header, index) => (
        index === 0 ? header.replace(/^\uFEFF/, '').trim() : header.trim()
    ));
    const missingHeaders = REQUIRED_HEADERS.filter((header) => !headers.includes(header));
    if (missingHeaders.length) {
        throw new Error(`CSV is missing required columns: ${missingHeaders.join(', ')}.`);
    }

    return rows.map((values, index) => {
        const lineNumber = index + 2;
        if (values.length !== headers.length) {
            throw new Error(`CSV line ${lineNumber}: expected ${headers.length} columns, received ${values.length}.`);
        }

        const record = Object.fromEntries(headers.map((header, column) => [header, values[column]]));
        const city = requiredText(record, 'city', lineNumber);
        const locality = requiredText(record, 'locality', lineNumber);
        const propertyType = requiredText(record, 'property_type', lineNumber);

        const bedrooms = numericValue(record, 'bedrooms', lineNumber);
        const bathrooms = numericValue(record, 'bathrooms', lineNumber);
        const sqftLiving = numericValue(record, 'sqft_living', lineNumber);
        const sqftLot = numericValue(record, 'sqft_lot', lineNumber);
        const floors = numericValue(record, 'floors', lineNumber);
        const yearBuilt = numericValue(record, 'year_built', lineNumber);
        const yearRenovated = numericValue(record, 'year_renovated', lineNumber);
        const parking = numericValue(record, 'parking', lineNumber);
        const nearbySchools = numericValue(record, 'nearby_schools', lineNumber);
        const nearbyHospitals = numericValue(record, 'nearby_hospitals', lineNumber);
        const balconies = numericValue(record, 'balcony', lineNumber);
        const price = numericValue(record, 'price', lineNumber);
        const facing = requiredText(record, 'facing', lineNumber);
        const lift = requiredText(record, 'lift', lineNumber);
        const furnishing = requiredText(record, 'furnishing', lineNumber);
        const society = requiredText(record, 'society', lineNumber);
        const garden = requiredText(record, 'garden', lineNumber);

        return {
            city,
            locality,
            bedrooms,
            bathrooms,
            sqftLiving,
            sqftLot,
            floors,
            yearBuilt,
            yearRenovated,
            propertyType,
            parking,
            facing,
            lift,
            furnishing,
            nearbySchools,
            nearbyHospitals,
            society,
            balconies,
            garden,
            price,
        };
    });
}

function toListingDocument(record, index, imageUrl) {
    const title = `${record.bedrooms} BHK ${record.propertyType} - ${record.locality}, ${record.city}`;
    const description = [
        `${record.bedrooms} bedroom, ${record.bathrooms} bathroom ${record.propertyType.toLowerCase()} for sale in ${record.locality}, ${record.city}, India.`,
        `Living area: ${record.sqftLiving.toLocaleString('en-IN')} sq ft; lot area: ${record.sqftLot.toLocaleString('en-IN')} sq ft.`,
        `Built in ${record.yearBuilt}; ${record.furnishing.toLowerCase()}; ${record.parking} parking spaces; ${record.lift.toLowerCase()} lift.`,
        `Society: ${record.society}. Nearby schools: ${record.nearbySchools}; nearby hospitals: ${record.nearbyHospitals}.`,
    ].join(' ');

    return {
        sourceId: `india-house-prices-${String(index + 1).padStart(4, '0')}`,
        title: title.slice(0, 80),
        description,
        image: imageUrl ? { filename: 'pexels', url: imageUrl } : undefined,
        price: record.price,
        location: record.locality,
        city: record.city,
        country: 'India',
        listingType: 'sale',
        propertyDetails: {
            bedrooms: record.bedrooms,
            bathrooms: record.bathrooms,
            sqftLiving: record.sqftLiving,
            sqftLot: record.sqftLot,
            floors: record.floors,
            yearBuilt: record.yearBuilt,
            yearRenovated: record.yearRenovated,
            propertyType: record.propertyType,
            parking: record.parking,
            facing: record.facing,
            lift: record.lift,
            furnishing: record.furnishing,
            nearbySchools: record.nearbySchools,
            nearbyHospitals: record.nearbyHospitals,
            society: record.society,
            balconies: record.balconies,
            garden: record.garden,
        },
    };
}

module.exports = { parseHousePriceCsv, toListingDocument };
