const mongoose = require("mongoose");
const Schema = mongoose.Schema;
const Review = require("./review.js");

const listingSchema = new Schema({
    title: {
        type: String,
        required: true,
        trim: true,
        minlength: 3,
        maxlength: 80,
    },

    description: {
        type: String,
        trim: true,
        required: true,
        minlength: 20,
    },

    image: {
        filename: {
            type: String,
            default: "listingimage",
        },

        url: {
            type: String,

            default:
                "https://images.unsplash.com/photo-1777734582660-e0635eea3bd1?q=80&w=712&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D",

            set: (v) =>
                v === ""
                    ? "https://images.unsplash.com/photo-1777734582660-e0635eea3bd1?q=80&w=712&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D"
                    : v,
        },
    },

    price: {
        type: Number,
        required: true,
        min: 0,
    },
    location: {
        type: String,
        required: true,
        trim: true,
    },
    country: {
        type: String,
        required: true,
        trim: true,
    },
    city: {
        type: String,
        trim: true,
    },
    listingType: {
        type: String,
        enum: ["stay", "sale"],
        default: "stay",
        index: true,
    },
    sourceId: {
        type: String,
        unique: true,
        sparse: true,
    },
    propertyDetails: {
        bedrooms: Number,
        bathrooms: Number,
        sqftLiving: Number,
        sqftLot: Number,
        floors: Number,
        yearBuilt: Number,
        yearRenovated: Number,
        propertyType: String,
        parking: Number,
        facing: String,
        lift: String,
        furnishing: String,
        nearbySchools: Number,
        nearbyHospitals: Number,
        society: String,
        balconies: Number,
        garden: String,
    },
    author: {
        type: Schema.Types.ObjectId,
        ref: "User",
    },
    reviews: [
        {
            type: Schema.Types.ObjectId,
            ref: "Review",
        },
    ],
});

listingSchema.post("findOneAndDelete", async (listing) => {
    if (listing) {
        await Review.deleteMany({ _id: { $in: listing.reviews } });
    }
});

const Listing = mongoose.model("Listing", listingSchema);

module.exports = Listing;