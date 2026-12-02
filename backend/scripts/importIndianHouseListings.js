require('dotenv').config();

const fs = require('node:fs/promises');
const path = require('node:path');
const mongoose = require('mongoose');
const Listing = require('../models/listing');
const pexels = require('../utils/pexels');
const { parseHousePriceCsv, toListingDocument } = require('../utils/indiaHouseListings');
const MONGO_URL = require('../utils/mongoUrl');

const CSV_PATH = path.resolve(__dirname, '..', '..', 'listings', 'indian_house_prices.csv');
const DEFAULT_IMAGE_URL = new Listing().image.url;

async function getLocationImages(records) {
    const images = new Map();
    const locations = new Map();

    for (const record of records) {
        const key = `${record.locality}\u0000${record.city}`;
        if (!locations.has(key)) locations.set(key, record);
    }

    if (!process.env.PEXELS_API_KEY) {
        console.warn('PEXELS_API_KEY is missing; new records will use the default listing image.');
        return images;
    }

    console.log(`Fetching Pexels photos for ${locations.size} unique localities.`);
    for (const [key, record] of locations) {
        try {
            const imageUrl = await pexels.getImageForQuery(
                `${record.locality}, ${record.city}, India`,
                1,
                { exactQuery: true, title: `${record.propertyType} house` }
            );
            if (imageUrl) images.set(key, imageUrl);
        } catch (error) {
            const reason = error.status ? `HTTP ${error.status}` : error.message;
            console.warn(`Pexels request failed (${reason}); using default images for remaining records.`);
            break;
        }
    }

    console.log(`Resolved Pexels images for ${images.size} of ${locations.size} localities.`);
    return images;
}

async function main() {
    const csv = await fs.readFile(CSV_PATH, 'utf8');
    const records = parseHousePriceCsv(csv);
    if (!records.length) {
        throw new Error('The India house-price CSV contains no listing records.');
    }

    const locationImages = await getLocationImages(records);
    const operations = records.map((record, index) => {
        const key = `${record.locality}\u0000${record.city}`;
        const imageUrl = locationImages.get(key);
        const listing = toListingDocument(record, index, imageUrl);
        const { image, ...fields } = listing;
        const update = { $set: fields };

        if (image) {
            update.$set.image = image;
        } else {
            update.$setOnInsert = {
                image: { filename: 'listingimage', url: DEFAULT_IMAGE_URL },
            };
        }

        return {
            updateOne: {
                filter: { sourceId: listing.sourceId },
                update,
                upsert: true,
            },
        };
    });

    await mongoose.connect(MONGO_URL, {
        authSource: 'admin',
        serverSelectionTimeoutMS: 10000,
        socketTimeoutMS: 45000,
    });

    try {
        const result = await Listing.bulkWrite(operations, { ordered: true });
        console.log(
            `Imported ${records.length} dataset rows: ${result.upsertedCount} added, ${result.modifiedCount} updated.`
        );
    } finally {
        await mongoose.disconnect();
    }
}

if (require.main === module) {
    main().catch((error) => {
        console.error('India house-listing import failed:', error.message);
        process.exitCode = 1;
    });
}

module.exports = { getLocationImages, main };
