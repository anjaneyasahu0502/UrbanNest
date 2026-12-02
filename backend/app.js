const path = require('path');
const dotenvConfig = process.env.CF_WORKER === 'true'
    ? {}
    : require('dotenv').config({ path: path.join(__dirname, '.env') });
const isCloudflareWorker = process.env.CF_WORKER === 'true';
const groqSettingNames = ['GROQ_API_KEY', 'GROQ_MODEL'];
const overriddenGroqSettings = groqSettingNames.filter((name) => (
    dotenvConfig.parsed
    && Object.prototype.hasOwnProperty.call(dotenvConfig.parsed, name)
    && process.env[name] !== dotenvConfig.parsed[name]
));
if (process.env.NODE_ENV === 'development' && dotenvConfig.parsed) {
    for (const name of groqSettingNames) {
        if (Object.prototype.hasOwnProperty.call(dotenvConfig.parsed, name)) {
            process.env[name] = dotenvConfig.parsed[name];
        }
    }
    if (overriddenGroqSettings.length) {
        console.warn(`${overriddenGroqSettings.join(' and ')} from backend/.env override the process environment for development.`);
    }
} else if (overriddenGroqSettings.length) {
    console.warn(`${overriddenGroqSettings.join(' and ')} from the process environment override backend/.env.`);
}
const express = require('express');
const app = express();
const mongoose = require('mongoose');
const ejs = isCloudflareWorker ? null : require('ejs');
const ejsMate = isCloudflareWorker ? null : require('ejs-mate');
const viewsPath = isCloudflareWorker ? '/' : path.join(__dirname, 'views');
const workerTemplates = isCloudflareWorker ? require('./worker-templates.generated.cjs') : null;
const methodOverride = require('method-override');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const cors = require('cors');
const session = require('express-session');
const flash = require('connect-flash');
const cookieParser = require('cookie-parser');
const passport = require('passport');
const LocalStrategy = require('passport-local');

const ExpressError = require('./utils/ExpressError.js');
const Listing = require('./models/listing.js');
const Booking = require('./models/booking.js');
const Review = require('./models/review.js');
const User = require('./models/user.js');
const { buildUserIdentifierQuery } = require('./utils/userIdentity.js');

const listingsRouter   = require('./routes/listings.js');
const reviewsRouter    = require('./routes/reviews.js');
const bookingsRouter   = require('./routes/bookings.js');
const bookingsUserRouter = require('./routes/bookingsUser.js');
const bookingsHostRouter = require('./routes/bookingsHost.js');
const webhooksRouter   = require('./routes/webhooks.js');
const chatbotRouter    = require('./routes/chatbot.js');
const authRouter       = require('./routes/auth.js');

const MONGO_URL = require('./utils/mongoUrl');
const PORT = process.env.PORT || 8080;

function workerViewName(viewName, fromView) {
    let resolved = viewName.startsWith('/')
        ? viewName.slice(1)
        : fromView
            ? path.posix.join(path.posix.dirname(fromView), viewName)
            : viewName;
    resolved = path.posix.normalize(resolved).replace(/^(\.\/)+/, '');
    if (path.posix.extname(resolved) === '') resolved += '.ejs';
    if (resolved.startsWith('../')) {
        throw new Error(`Invalid Worker view path: ${viewName}`);
    }
    return resolved;
}

function renderWorkerView(viewName, options) {
    function render(name, locals, applyLayout) {
        const template = workerTemplates[name];
        if (!template) {
            throw new Error(`Worker view template not found: ${name}`);
        }

        let requestedLayout;
        const include = (partialName, includeLocals) => {
            const partialView = workerViewName(partialName, name);
            return render(partialView, { ...locals, ...includeLocals }, false);
        };
        const output = template({
            ...locals,
            include,
            layout: (layoutName) => {
                requestedLayout = layoutName;
            },
        }, workerTemplates.escapeXML, include, (error) => {
            throw error;
        });

        if (applyLayout && requestedLayout) {
            const layoutView = workerViewName(requestedLayout, name);
            return render(layoutView, { ...locals, body: output }, false);
        }
        return output;
    }

    return render(workerViewName(viewName), options, true);
}

// Cached connection for serverless environments (Vercel)
let cachedConnection = null;

async function connectDB() {
    if (cachedConnection && mongoose.connection.readyState === 1) {
        return cachedConnection;
    }
    if (!MONGO_URL) {
        throw new Error('MONGO_URL must be configured in backend/.env.');
    }
    cachedConnection = await mongoose.connect(MONGO_URL, {
        // Atlas database users authenticate against the admin database unless
        // the connection string explicitly names a different authSource.
        authSource: 'admin',
        serverSelectionTimeoutMS: 10000,
        socketTimeoutMS: 45000,
    });
    console.log(`Connected to MongoDB: ${mongoose.connection.host}/${mongoose.connection.name}`);
    return cachedConnection;
}

// Middleware to ensure DB is connected on every request (needed for Vercel serverless)
// Skip for chatbot route since it only calls Groq API, not MongoDB
app.use(async (req, res, next) => {
    if (req.path.startsWith('/sahayata')) return next();
    try {
        await connectDB();
        next();
    } catch (err) {
        console.error('DB connection error:', err.message);
        next(err);
    }
});

if (require.main === module) {
    connectDB()
        .then(() => {
            app.listen(PORT, () => {
                console.log(`UrbanNest backend running on port ${PORT}`);
                require('./utils/openBrowser')(`http://localhost:${PORT}`);
            });
        })
        .catch((err) => {
            console.error('MongoDB connection failed:', err.message);
            process.exit(1);
        });
}

// ── CORS ─────────────────────────────────────────────────────────────────────
const allowedOrigins = (process.env.FRONTEND_ORIGIN || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
const localOrigins = process.env.NODE_ENV === 'production'
    ? []
    : [
        `http://localhost:${PORT}`,
        `http://127.0.0.1:${PORT}`,
        `http://[::1]:${PORT}`,
    ];

app.use(cors({
    origin: (origin, cb) => {
        // Allow: no origin (same-origin forms, curl), null origin (file://, sandboxed iframes),
        // the local app origin in development, or explicitly configured origins.
        if (!origin || origin === 'null') return cb(null, true);
        if (
            allowedOrigins.length === 0
            || allowedOrigins.includes(origin)
            || localOrigins.includes(origin)
        ) {
            return cb(null, true);
        }
        cb(new Error(`CORS blocked: ${origin}`));
    },
    credentials: true,
}));

// ── View engine ───────────────────────────────────────────────────────────────
app.set('view engine', 'ejs');
app.set('views', viewsPath);
if (isCloudflareWorker) {
    app.render = (view, options, callback) => {
        try {
            const renderOptions = {
                ...app.locals,
                ...(options && options._locals ? options._locals : {}),
                ...options,
            };
            delete renderOptions._locals;
            callback(null, renderWorkerView(view, renderOptions));
        } catch (error) {
            callback(error);
        }
    };
} else {
    app.engine('ejs', ejsMate);
}

// ── Body / method ────────────────────────────────────────────────────────────
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(methodOverride('_method'));

// ── Static files ─────────────────────────────────────────────────────────────
if (process.env.CF_WORKER !== 'true') {
    app.use(express.static(path.join(__dirname, 'public'), {
        setHeaders: (res) => {
            res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=3600');
        },
    }));
}

// ── Security ─────────────────────────────────────────────────────────────────
app.use(helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
}));

app.set('trust proxy', 1);

const limiter = rateLimit({ windowMs: 60 * 1000, max: 100 });
app.use(limiter);

// ── Session / flash ───────────────────────────────────────────────────────────
app.use(cookieParser());
const sessionSecret = process.env.SESSION_SECRET;
if (process.env.CF_WORKER === 'true' && !sessionSecret) {
    throw new Error('SESSION_SECRET must be configured as a Cloudflare Worker secret.');
}
app.use(session({
    secret: sessionSecret || 'dev-secret-change-me',
    ...(process.env.CF_WORKER === 'true' ? {
        store: require('connect-mongo').MongoStore.create({
            mongoUrl: MONGO_URL,
            collectionName: 'sessions',
            ttl: 60 * 60 * 24,
        }),
    } : {}),
    resave: false,
    saveUninitialized: false,
    cookie: {
        maxAge: 1000 * 60 * 60 * 24,
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
    },
}));
app.use(flash());

// ── Passport ──────────────────────────────────────────────────────────────────
app.use(passport.initialize());
app.use(passport.session());

passport.use(new LocalStrategy(async (username, password, done) => {
    try {
        const user = await User.findOne(buildUserIdentifierQuery(username));
        if (!user) return done(null, false, { message: 'Incorrect username.' });
        const valid = await user.validatePassword(password);
        if (!valid) return done(null, false, { message: 'Incorrect password.' });
        return done(null, user);
    } catch (err) {
        return done(err);
    }
}));

passport.serializeUser((user, done) => done(null, user.id));
passport.deserializeUser(async (id, done) => {
    try {
        const u = await User.findById(id);
        done(null, u);
    } catch (e) {
        done(e);
    }
});

// ── Locals ────────────────────────────────────────────────────────────────────
app.use((req, res, next) => {
    res.locals.currentPath  = req.path;
    res.locals.success      = req.flash('success');
    res.locals.error        = req.flash('error');
    res.locals.currentUser  = req.user || null;
    res.locals.cloudflareOtpAuth = process.env.CF_WORKER === 'true';
    next();
});

// ── Routes ────────────────────────────────────────────────────────────────────
app.use('/listings', listingsRouter);
app.use('/listings/:id/reviews', reviewsRouter);
app.use('/auth', authRouter);
app.use('/listings/:id/bookings', bookingsRouter);
app.use('/bookings/host', bookingsHostRouter);
app.use('/bookings', bookingsUserRouter);
app.use('/webhooks', webhooksRouter);
app.use('/sahayata', chatbotRouter);
app.use('/sahayata', (req, res) => {
    res.status(404).json({
        response: 'Sahayata endpoint not found.',
        error: true,
    });
});

// ── Home ──────────────────────────────────────────────────────────────────────
app.get('/', async (req, res, next) => {
    try {
        const [listingCount, bookingCount, reviewCount, userCount, recentListings, recentBookings] =
            await Promise.all([
                Listing.countDocuments(),
                Booking.countDocuments(),
                Review.countDocuments(),
                User.countDocuments(),
                Listing.find({}).sort({ _id: -1 }).limit(4).populate('author'),
                Booking.find({}).sort({ createdAt: -1 }).limit(4).populate('listing').populate('user'),
            ]);

        res.render('home', {
            stats: { listingCount, bookingCount, reviewCount, userCount },
            recentListings,
            recentBookings,
        });
    } catch (err) {
        next(err);
    }
});

app.get('/privacy', (req, res) => {
    res.render('info', {
        title: 'Privacy Policy',
        heading: 'Privacy Policy',
        message: 'UrbanNest does not sell or share your personal data with third parties.',
    });
});

app.get('/terms', (req, res) => {
    res.render('info', {
        title: 'Terms and Conditions',
        heading: 'Terms and Conditions',
        message: 'By using UrbanNest you agree to our terms of service.',
    });
});

// ── 404 ───────────────────────────────────────────────────────────────────────
app.all(/.*/, (req, res, next) => {
    next(new ExpressError(404, 'Page Not Found'));
});

// ── Error handler ────────────────────────────────────────────────────────────
app.use((err, req, res, next) => {
    if (err.name === 'CastError') err = new ExpressError(404, 'Listing not found');
    if (err.name === 'ValidationError' && !err.statusCode) err = new ExpressError(400, 'Validation failed');
    const { statusCode = 500, message = 'Something went wrong' } = err;
    if (req.path.startsWith('/sahayata')) {
        console.error('Sahayata request error:', err.message);
        return res.status(statusCode).json({
            response: 'Sahayata could not process the request. Please try again.',
            error: true,
        });
    }
    res.status(statusCode).render('error', { statusCode, message, err });
});

module.exports = app;
